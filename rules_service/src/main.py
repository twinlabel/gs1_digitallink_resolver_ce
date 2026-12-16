"""Rules service API (Flask). Mounted under /rules-api.

Identity: # TODO (coming): authentication and SSO. For now the caller names itself in the `X-User`
header and the service trusts it. Roles/tenant isolation are enforced as if that header were verified.
"""
from __future__ import annotations

import copy
import re
import json
import os

from flask import Flask, Response, jsonify, request

import engine
import importer
import link_types
import preview
import publisher
import service
import templates
from graph import LANGUAGES, MARKETS
from store import Store

PREFIX = '/rules-api'
# Treat Resolver CE v3 limitations (warnings) as blocking too, e.g. unlisted languages getting a choice list.
STRICT = os.environ.get('STRICT_SINGLE_ANSWER', '1') == '1'
# Pages made from templates are served by this service; links to them start with this public address.
PUBLIC_BASE_URL = os.environ.get('PUBLIC_BASE_URL', 'http://localhost:8090').rstrip('/')


def create_app(store: Store | None = None, client: publisher.DataEntryClient | None = None) -> Flask:
    app = Flask(__name__)
    app.config['MAX_CONTENT_LENGTH'] = 70 * 1024 * 1024  # CSV + images ZIP
    store = store or Store()
    client = client or publisher.DataEntryClient()

    def fail(status, message, **extra):
        return jsonify({'error': message, **extra}), status

    class Denied(Exception):
        def __init__(self, status, message):
            self.status, self.message = status, message

    @app.errorhandler(Denied)
    def _denied(e):
        return fail(e.status, e.message)

    @app.errorhandler(service.ValidationError)
    def _invalid(e):
        return fail(400, str(e))

    def current_user() -> str:
        user = request.headers.get('X-User', '').strip()
        if not user:
            raise Denied(401, 'X-User header required')
        return user

    def authorise(tenant_id, scope_id=None, write=False, by_id=None):
        """Tenant isolation + roles. Non-members get 404 so tenants cannot be probed."""
        rows = [m for m in store.memberships(current_user()) if m['tenant_id'] == tenant_id]
        if not rows:
            raise Denied(404, 'not found')
        if any(m['role'] == 'corporate_admin' for m in rows):
            return
        if scope_id is None:
            return
        by_id = by_id or service.index(store.scopes(tenant_id))
        if scope_id not in by_id:
            raise Denied(404, 'not found')
        scope = by_id[scope_id]
        brand = service.brand_of(by_id, scope_id)
        if scope['kind'] == 'tenant':  # corporate defaults: readable by members, writable by admins only
            if write:
                raise Denied(403, 'only a corporate admin can change corporate defaults')
            return
        mine = [m for m in rows if m['brand_id'] in (None, brand)]
        if not mine:
            raise Denied(403, 'no access to this brand')
        if write and not any(m['role'] == 'brand_manager' for m in mine):
            raise Denied(403, 'your role is read-only here')

    def load(tenant_id, scope_id=None, write=False):
        by_id = service.index(store.scopes(tenant_id))
        authorise(tenant_id, scope_id, write, by_id)
        return by_id

    @app.get(PREFIX + '/health')
    def health():
        return jsonify({'status': 'ok'})

    @app.get(PREFIX + '/meta')
    def meta():
        return jsonify({'narrowingOrder': engine.NARROWING_ORDER, 'languages': LANGUAGES, 'markets': MARKETS,
                        'aiOrder': engine.AI_ORDER, 'linkTypes': link_types.catalogue()})

    @app.get(PREFIX + '/me')
    def me():
        return jsonify({'user': current_user(), 'memberships': store.memberships(current_user())})

    @app.get(PREFIX + '/tenants/<tid>/tree')
    def tree(tid):
        by_id = load(tid)
        visible = {}
        for sid in by_id:
            try:
                authorise(tid, sid, False, by_id)
                visible[sid] = {k: by_id[sid][k] for k in ('id', 'kind', 'key', 'name', 'parent_id')} | {'children': []}
            except Denied:
                continue
        root = None
        for node in visible.values():
            if node['parent_id'] in visible:
                visible[node['parent_id']]['children'].append(node)
            elif node['kind'] == 'tenant':
                root = node
        if root is None:  # brand-scoped user: still show corporate root for orientation
            root = {**{k: by_id[tid][k] for k in ('id', 'kind', 'key', 'name', 'parent_id')}, 'children': []}
            root['children'] = [n for n in visible.values() if n['kind'] == 'brand']
        return jsonify(root)

    @app.get(PREFIX + '/tenants/<tid>/scopes/<sid>')
    def scope_detail(tid, sid):
        by_id = load(tid, sid)
        return jsonify(service.scope_view(by_id, sid))

    @app.post(PREFIX + '/tenants/<tid>/scopes')
    def create_scope(tid):
        body = request.get_json(force=True)
        by_id = load(tid, body.get('parent_id'), write=True)
        parent = by_id[body['parent_id']]
        kind, key = body.get('kind'), body.get('key')
        service.validate_new_scope(parent, kind, key)
        if kind == 'brand':
            authorise(tid)  # brands are created by corporate admins
            if not any(m['role'] == 'corporate_admin' for m in store.memberships(current_user())
                       if m['tenant_id'] == tid):
                raise Denied(403, 'only a corporate admin can create brands')
        if kind == 'sku' and store.gtin_taken(key):
            return fail(409, 'this GTIN is already managed')
        name = (body.get('name') or key or '').strip()
        if not name:
            raise service.ValidationError('name is required')
        siblings = (s for s in by_id.values() if s['parent_id'] == parent['id'] and s['kind'] == kind)
        if kind == 'brand':
            if any(s['name'].strip().lower() == name.lower() for s in siblings):
                return fail(409, 'A brand with this name already exists in this company.')
        elif any(s['key'] == key for s in siblings):
            return fail(409, 'already exists')
        scope = store.create_scope(tid, kind, parent['id'], key, name, service.validate_rules(body.get('rules') or {}))
        return jsonify(scope), 201

    @app.patch(PREFIX + '/tenants/<tid>/scopes/<sid>')
    def update_scope(tid, sid):
        by_id = load(tid, sid, write=True)
        body = request.get_json(force=True)
        rules = service.validate_rules(body['rules']) if 'rules' in body else None
        settings = None
        if 'settings' in body:
            kind = by_id[sid]['kind']
            settings = service.validate_settings(kind, body['settings'])
            owner = store.domain_owner(settings['domain']) if settings.get('domain') else None
            if owner and owner['id'] != sid:
                raise service.ValidationError('that resolver domain already belongs to another brand')
            if kind in ('sku', 'brand', 'tenant'):  # keep what the form does not edit, e.g. image name, QR guideline
                settings = {**{k: v for k, v in by_id[sid]['settings'].items() if k not in body['settings']}, **settings}
        store.update_scope(tid, sid, name=body.get('name'), rules=rules, settings=settings)
        return jsonify(store.get_scope(tid, sid))

    @app.get(PREFIX + '/tenants/<tid>/scopes/<sid>/image')
    def product_image(tid, sid):
        load(tid, sid)
        img = store.get_image(tid, sid)
        if not img:
            return fail(404, 'no image')
        return Response(img['data'], mimetype=img['mime'], headers={'Cache-Control': 'private, max-age=300',
                                                                     'X-Content-Type-Options': 'nosniff'})

    @app.post(PREFIX + '/tenants/<tid>/import')
    def import_products(tid):
        """multipart: `csv` (required), `images` (ZIP, optional), `domains` (JSON {brand name: domain}),
        `create_brands` ('1'), `apply` ('1'; otherwise a dry run)."""
        by_id = load(tid)
        admin = any(m['role'] == 'corporate_admin' for m in store.memberships(current_user()) if m['tenant_id'] == tid)

        def can_write(brand_id):
            try:
                authorise(tid, brand_id, True, by_id)
                return True
            except Denied:
                return False

        if not admin and not any(m['role'] == 'brand_manager' for m in store.memberships(current_user())
                                 if m['tenant_id'] == tid):
            raise Denied(403, 'your role is read-only here')
        if 'csv' not in request.files:
            raise service.ValidationError('attach the products CSV as `csv`')
        try:
            domains = json.loads(request.form.get('domains') or '{}')
            result = importer.run(
                store, tid, by_id, request.files['csv'].read(),
                request.files['images'].read() if 'images' in request.files else None,
                domains if isinstance(domains, dict) else {}, request.form.get('create_brands') == '1',
                can_write, admin, request.form.get('apply') == '1')
        except importer.ImportError_ as e:
            raise service.ValidationError(str(e))
        return jsonify(result)

    @app.delete(PREFIX + '/tenants/<tid>/scopes/<sid>')
    def delete_scope(tid, sid):
        by_id = load(tid, sid, write=True)
        if by_id[sid]['kind'] == 'tenant':
            return fail(400, 'the corporate root cannot be deleted')
        store.delete_scope(tid, sid)
        return '', 204

    @app.put(PREFIX + '/tenants/<tid>/scopes/<sid>/links')
    def put_link(tid, sid):
        load(tid, sid, write=True)
        link = service.validate_link(request.get_json(force=True))
        return jsonify(store.upsert_link(tid, sid, link, request.args.get('id'))), 200

    @app.post(PREFIX + '/tenants/<tid>/scopes/<sid>/edit')
    def edit_links(tid, sid):
        """Several link changes at once, used by editing in the graph. body: {ops: [{op: 'put', id?, link} |
        {op: 'delete', id}], dryRun}. All ops are validated first; with dryRun nothing is written and the publish
        checks that the result would have are returned, so the graph can show badges while the user types."""
        by_id = load(tid, sid, write=True)
        body = request.get_json(force=True)
        ops = body.get('ops') or []
        own = {l['id'] for l in by_id[sid]['links']}
        clean = []
        for op in ops:
            if op.get('op') == 'delete' and op.get('id') in own:
                clean.append(op)
            elif op.get('op') == 'put' and (not op.get('id') or op['id'] in own):
                clean.append({**op, 'link': service.validate_link(op.get('link') or {})})
            else:
                raise service.ValidationError('unknown change, or a link that belongs to another level')
        trial = copy.deepcopy(by_id)
        links = trial[sid]['links']
        for n, op in enumerate(clean):
            if op['op'] == 'delete':
                links[:] = [l for l in links if l['id'] != op['id']]
            elif op.get('id'):
                links[:] = [{**l, **op['link']} if l['id'] == op['id'] else l for l in links]
            else:
                links.append({**op['link'], 'id': f'new{n}', 'scope_id': sid})
        view = service.scope_view(trial, sid)
        result = {'issues': view['issues'], 'blocking': bool(engine.blocking(view['documentIssues'], STRICT))}
        if body.get('dryRun'):
            return jsonify(result)
        for op in clean:
            if op['op'] == 'delete':
                store.delete_link(tid, sid, op['id'])
            else:
                store.upsert_link(tid, sid, op['link'], op.get('id'))
        return jsonify(result)

    @app.delete(PREFIX + '/tenants/<tid>/scopes/<sid>/links/<lid>')
    def delete_link(tid, sid, lid):
        load(tid, sid, write=True)
        store.delete_link(tid, sid, lid)
        return '', 204

    @app.post(PREFIX + '/tenants/<tid>/scopes/<sid>/simulate')
    def simulate(tid, sid):
        by_id = load(tid, sid)
        return jsonify(service.simulate_scope(by_id, sid, request.get_json(force=True)))

    def skus_under(by_id, sid):
        scope = by_id[sid]
        if scope['kind'] in ('sku', 'qualifier'):
            return [service.sku_of(by_id, sid)]
        return [s for s in service.descendants(by_id, sid) if s['kind'] == 'sku']

    @app.get(PREFIX + '/tenants/<tid>/scopes/<sid>/status')
    def status(tid, sid):
        by_id = load(tid, sid)
        out = []
        for sku in skus_under(by_id, sid):
            try:
                st = publisher.status(client, store, tid, sku, service.sku_entries(by_id, sku['id']))
            except Exception as e:  # resolver unreachable etc.
                st = {'state': 'unknown', 'anchor': '/01/' + sku['key'], 'changes': [], 'error': str(e)}
            out.append({'sku_id': sku['id'], 'name': sku['name'], **st})
        return jsonify(out)

    @app.get(PREFIX + '/internal/domain-gate')
    def domain_gate():
        """Called by the proxy (nginx auth_request) before a resolve request. 204 = pass on to the resolver,
        403 = this brand's domain was asked for a GTIN of another brand. Unknown hosts pass (upstream behaviour)."""
        host = (request.headers.get('X-Original-Host') or '').split(':')[0].lower()
        m = re.match(r'^/01/(\d{8,14})(?:/|\?|$)', request.headers.get('X-Original-URI') or '')
        owner = store.domain_owner(host) if host and m else None
        if not owner:
            return '', 204
        gtin = m.group(1).zfill(14)
        return ('', 204) if store.brand_of_gtin(gtin) == owner['id'] else ('', 403)

    @app.post(PREFIX + '/tenants/<tid>/scopes/<sid>/publish')
    def publish(tid, sid):
        by_id = load(tid, sid, write=True)
        force = bool((request.get_json(silent=True) or {}).get('force'))
        results, blocked = [], False
        skus = skus_under(by_id, sid)
        plans = []
        for sku in skus:
            entries = service.sku_entries(by_id, sku['id'])
            issues = engine.validate_entries(entries)
            if engine.blocking(issues, STRICT):
                blocked = True
                results.append({'sku_id': sku['id'], 'anchor': '/01/' + sku['key'], 'result': 'blocked',
                                'issues': issues})
            plans.append((sku, entries))
        if blocked:  # all-or-nothing: nothing is written if any identifier cannot give a single answer
            return jsonify({'published': False, 'results': results}), 422
        for sku, entries in plans:
            try:
                results.append({'sku_id': sku['id'], **publisher.publish(client, store, tid, sku, entries, force)})
            except Exception as e:
                results.append({'sku_id': sku['id'], 'anchor': '/01/' + sku['key'], 'result': 'failed',
                                'detail': str(e)})
        ok = all(r['result'] in ('published', 'unchanged') for r in results)
        return jsonify({'published': ok, 'results': results}), 200 if ok else 409

    # pages from templates ----------------------------------------------------------------------
    def page_url(sid, linktype, language):
        short = linktype.split(':', 1)[1]
        return f"{PUBLIC_BASE_URL}/p/{sid}/{short}" + (f'/{language}' if language else '')

    def page_language(raw):
        language = (raw or '').strip() or None
        if language and (language == 'und' or not service.LANG_RE.match(language)):
            raise service.ValidationError("language must be a BCP 47 tag such as 'sv' (leave empty for any language)")
        return language

    def page_context(by_id, sid, language):
        brand = by_id.get(service.brand_of(by_id, sid) or '')
        is_sku = by_id[sid]['kind'] == 'sku'
        return {'product': '' if by_id[sid]['kind'] == 'brand' else by_id[sid]['name'],
                'brand': (brand or {}).get('name', ''), 'language': language or '',
                'image_url': f'{PUBLIC_BASE_URL}/p/{sid}/_image' if is_sku else None}

    def template_or_404(linktype):
        linktype = 'gs1:' + linktype.removeprefix('gs1:')
        if linktype not in templates.TEMPLATES:
            raise Denied(404, 'no template for this link type')
        return linktype

    @app.get(PREFIX + '/page-templates')
    def page_templates():
        current_user()
        return jsonify(templates.public_templates())

    @app.get(PREFIX + '/tenants/<tid>/scopes/<sid>/pages')
    def list_pages(tid, sid):
        load(tid, sid)
        return jsonify([{**p, 'url': page_url(sid, p['linktype'], p['language'])} for p in store.pages(tid, sid)])

    @app.post(PREFIX + '/tenants/<tid>/scopes/<sid>/pages/<linktype>/render')
    def render_page(tid, sid, linktype):
        by_id = load(tid, sid)
        linktype = template_or_404(linktype)
        body = request.get_json(force=True)
        language = page_language(body.get('language'))
        try:
            doc = templates.render(linktype, body.get('content') or {}, page_context(by_id, sid, language))
        except templates.ContentError as e:
            raise service.ValidationError(str(e))
        return jsonify({'html': doc})

    @app.put(PREFIX + '/tenants/<tid>/scopes/<sid>/pages/<linktype>')
    def put_page(tid, sid, linktype):
        by_id = load(tid, sid, write=True)
        linktype = template_or_404(linktype)
        body = request.get_json(force=True)
        language = page_language(body.get('language'))
        try:
            content = templates.validate_content(linktype, body.get('content') or {})
        except templates.ContentError as e:
            raise service.ValidationError(str(e))
        label = templates.TEMPLATES[linktype]['label']
        link = service.validate_link({'linktype': linktype, 'href': page_url(sid, linktype, language),
                                      'title': f"{label} – {by_id[sid]['name']}", 'language': language})
        lid = store.upsert_link(tid, sid, link)['id']
        store.save_page(tid, sid, linktype, language, content, lid)
        return jsonify({'link_id': lid, 'url': link['href']})

    @app.delete(PREFIX + '/tenants/<tid>/scopes/<sid>/pages/<linktype>')
    def delete_page(tid, sid, linktype):
        load(tid, sid, write=True)
        linktype = template_or_404(linktype)
        language = page_language(request.args.get('language'))
        page = store.get_page(sid, linktype, language, tid)
        if not page:
            return fail(404, 'not found')
        if page['link_id']:
            store.delete_link(tid, sid, page['link_id'])
        store.delete_page(tid, sid, linktype, language)
        return '', 204

    @app.get('/p/<sid>/_image')
    def public_page_image(sid):
        scope = store.scope_any(sid)
        img = scope and store.get_image(scope['tenant_id'], sid)
        if not img:
            return Response('no image', status=404, mimetype='text/plain')
        return Response(img['data'], mimetype=img['mime'], headers={'Cache-Control': 'public, max-age=300',
                                                                     'X-Content-Type-Options': 'nosniff'})

    @app.get('/p/<sid>/<linktype>')
    @app.get('/p/<sid>/<linktype>/<language>')
    def public_page(sid, linktype, language=None):
        # Public and unauthenticated: this is what a scanner's phone opens. Framing is allowed on purpose (preview).
        lt = 'gs1:' + linktype
        page = store.get_page(sid, lt, language) if lt in templates.TEMPLATES else None
        if not page:
            return Response('Page not found', status=404, mimetype='text/plain')
        by_id = service.index(store.scopes(page['tenant_id']))
        doc = templates.render(lt, page['content'], page_context(by_id, sid, language))
        return Response(doc, mimetype='text/html', headers={
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; "
                                       "base-uri 'none'; form-action 'none'",
            'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache'})

    @app.get(PREFIX + '/preview-check')
    def preview_check():
        current_user()
        url = request.args.get('url', '')
        if not url.startswith(('http://', 'https://')):
            raise service.ValidationError('url must be http(s)')
        return jsonify(preview.check(url, PUBLIC_BASE_URL + '/p/'))

    # TODO (coming): scale testing and background import jobs.
    return app


def build_default_app() -> Flask:
    store = Store()
    if os.environ.get('SEED_DEMO', '1') == '1':
        import seed
        seed.seed(store)
    return create_app(store)


if __name__ == '__main__':
    build_default_app().run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))
