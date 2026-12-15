"""Glue between the store and the pure engine."""
from __future__ import annotations

import re

import engine
import qr
import graph as graphmod
from link_types import LINKTYPE_IDS

LANG_RE = re.compile(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$')
MARKET_RE = re.compile(r'^[A-Z]{2}$')
DOMAIN_RE = re.compile(r'^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$')
PRODUCT_FIELDS = ('sku', 'category', 'net_content', 'description', 'country_of_origin', 'price_eur', 'image_name')
CHILD_KIND = {'tenant': 'brand', 'brand': 'sku', 'sku': 'qualifier', 'qualifier': 'qualifier'}


class ValidationError(ValueError):
    pass


def index(scopes: list[dict]) -> dict[str, dict]:
    return {s['id']: s for s in scopes}


def chain_of(by_id: dict, scope_id: str) -> list[dict]:
    out = []
    while scope_id:
        scope = by_id[scope_id]
        out.append(scope)
        scope_id = scope['parent_id']
    return out[::-1]


def brand_of(by_id: dict, scope_id: str) -> str | None:
    return next((s['id'] for s in chain_of(by_id, scope_id) if s['kind'] == 'brand'), None)


def sku_of(by_id: dict, scope_id: str) -> dict | None:
    return next((s for s in chain_of(by_id, scope_id) if s['kind'] == 'sku'), None)


def descendants(by_id: dict, scope_id: str) -> list[dict]:
    kids = [s for s in by_id.values() if s['parent_id'] == scope_id]
    return kids + [d for k in kids for d in descendants(by_id, k['id'])]


def sku_entries(by_id: dict, sku_id: str) -> list[dict]:
    """The GTIN-level entry plus one entry per qualifier scope below it (parents first)."""
    scopes = [by_id[sku_id]] + sorted((d for d in descendants(by_id, sku_id) if d['kind'] == 'qualifier'),
                                      key=lambda s: len(chain_of(by_id, s['id'])))
    return [engine.build_entry(chain_of(by_id, s['id'])) for s in scopes]


def qualifier_path(chain: list[dict]) -> list[tuple[str, str]]:
    return [tuple(s['key'].split('=', 1)) for s in chain if s['kind'] == 'qualifier']


def normalise_domain(value: str | None) -> str | None:
    """'https://ID.Brand.com/' -> 'id.brand.com'. A resolver domain is a bare host name."""
    value = (value or '').strip().lower()
    value = re.sub(r'^https?://', '', value).rstrip('/')
    if not value:
        return None
    if not DOMAIN_RE.match(value):
        raise ValidationError("domain must be a host name such as 'id.brandname.com' (no path or port)")
    return value


def validate_settings(kind: str, settings: dict) -> dict:
    """Brand: the brand's own resolver domain. Product (SKU): descriptive data from imports.
    Corporation and brand may also hold a QR code guideline (`qr`)."""
    out = {}
    if 'qr' in settings:
        try:
            if settings['qr'] is not None:
                out['qr'] = qr.validate_qr_settings(kind, settings['qr'])
        except qr.QrError as e:
            raise ValidationError(str(e)) from e
        settings = {k: v for k, v in settings.items() if k != 'qr'}
    if kind == 'tenant' and not settings:
        return out
    if kind == 'brand':
        domain = normalise_domain(settings.get('domain'))
        return {**out, **({'domain': domain} if domain else {})}
    if kind == 'sku':
        out = {k: str(settings[k]).strip()[:2000] for k in PRODUCT_FIELDS if settings.get(k) not in (None, '')}
        origin = out.get('country_of_origin')
        if origin and not MARKET_RE.match(origin.upper()):
            raise ValidationError('country_of_origin must be an ISO 3166-1 alpha-2 code such as DE')
        if origin:
            out['country_of_origin'] = origin.upper()
        return out
    if settings:
        raise ValidationError(f'a {kind} has no settings')
    return out


def digital_link(by_id: dict, scope_id: str) -> str | None:
    """https://<brand domain>/01/<gtin>[/22/..][/10/..][/21/..]; None until the brand has a domain."""
    chain = chain_of(by_id, scope_id)
    brand = next((s for s in chain if s['kind'] == 'brand'), None)
    sku = next((s for s in chain if s['kind'] == 'sku'), None)
    domain = ((brand or {}).get('settings') or {}).get('domain')
    if not (domain and sku):
        return None
    path = ''.join(f"/{s['key'].replace('=', '/')}" for s in chain if s['kind'] == 'qualifier')
    return f"https://{domain}/01/{sku['key']}{path}"


def scope_view(by_id: dict, scope_id: str, entries_cache: dict | None = None) -> dict:
    """Everything the UI needs for one scope: effective rules/links with origin, graph and issues."""
    chain = chain_of(by_id, scope_id)
    scope = chain[-1]
    eff = engine.effective(chain)
    sku = sku_of(by_id, scope_id)
    doc_entries = sku_entries(by_id, sku['id']) if sku else [engine.build_entry(chain)]
    entry = next(e for e in doc_entries if e['_scope_id'] == scope_id)
    issues = engine.validate_entries(doc_entries)
    g = graphmod.build_graph(chain, entry, eff, issues)
    return {'scope': {k: scope[k] for k in ('id', 'kind', 'key', 'name', 'parent_id')},
            'breadcrumb': [{'id': s['id'], 'kind': s['kind'], 'name': s['name']} for s in chain],
            'ownRules': scope['rules'], 'effective': eff, 'graph': g,
            'issues': [i for i in issues if i['scope_id'] == scope_id], 'documentIssues': issues,
            'compiled': engine.public_entry(entry), 'defaultLinktype': entry['defaultLinktype'],
            'settings': scope.get('settings') or {}, 'digitalLink': digital_link(by_id, scope_id)}


def simulate_scope(by_id: dict, scope_id: str, request: dict) -> dict:
    chain = chain_of(by_id, scope_id)
    sku = sku_of(by_id, scope_id)
    doc_entries = sku_entries(by_id, sku['id']) if sku else [engine.build_entry(chain)]
    req = {**request, 'qualifiers': qualifier_path(chain)}
    if isinstance(req.get('languages'), str):
        req['languages'] = [x.strip() for x in req['languages'].split(',') if x.strip()]
    result = engine.simulate(doc_entries, req)
    view = scope_view(by_id, scope_id)
    entry = next(e for e in doc_entries if e['_scope_id'] == scope_id)
    path = result['path']
    result['highlight'] = (graphmod.highlight_path(view['graph'], result, entry['defaultLinktype'])
                           if path.get('linkset') or path.get('scope_id') == scope_id else [])
    return result


def validate_link(link: dict) -> dict:
    if (link.get('linktype') or '') not in LINKTYPE_IDS:
        raise ValidationError('choose one of the GS1 link types from the list')
    if not re.match(r'^https?://', link.get('href') or ''):
        raise ValidationError('href must be an http(s) URL')
    if not (link.get('title') or '').strip():
        raise ValidationError('title is required')
    language = link.get('language') or None
    if language and (language == 'und' or not LANG_RE.match(language)):
        raise ValidationError("language must be a BCP 47 tag such as 'sv' (leave empty for any language)")
    market = (link.get('market') or '').upper() or None
    if market and not MARKET_RE.match(market):
        raise ValidationError('market must be an ISO 3166-1 alpha-2 code such as SE')
    return {'linktype': link['linktype'], 'href': link['href'], 'title': link['title'].strip(),
            'type': link.get('type') or engine.DEFAULT_MEDIA, 'language': language, 'market': market}


def validate_rules(rules: dict) -> dict:
    out = {}
    if rules.get('defaultLinktype'):
        if rules['defaultLinktype'] not in LINKTYPE_IDS:
            raise ValidationError('defaultLinktype must be one of the GS1 link types in the list')
        out['defaultLinktype'] = rules['defaultLinktype']
    if rules.get('fallbackLanguage'):
        if not LANG_RE.match(rules['fallbackLanguage']):
            raise ValidationError('fallbackLanguage must be a BCP 47 tag')
        out['fallbackLanguage'] = rules['fallbackLanguage']
    ff = rules.get('finalFallback')
    if ff:
        if not re.match(r'^https?://', ff.get('href') or ''):
            raise ValidationError('finalFallback.href must be an http(s) URL')
        out['finalFallback'] = {'href': ff['href'], 'title': (ff.get('title') or 'Fallback').strip()}
    return out


# GS1 General Specifications: AI 22, 10 and 21 hold 1-20 characters. We accept the safe subset
# (letters, digits, - . _) so the value can be written into a Digital Link path without escaping.
QUALIFIER_VALUE_RE = re.compile(r'^[A-Za-z0-9._-]{1,20}$')


def gtin14(raw: str | None) -> str | None:
    """GTIN-8/12/13/14 -> zero-padded GTIN-14, or None if it is not 8, 12, 13 or 14 digits."""
    digits = re.sub(r'\s', '', raw or '')
    if not digits.isdigit() or len(digits) not in (8, 12, 13, 14):
        return None
    return digits.zfill(14)


def expected_check_digit(first13: str) -> int:
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(first13))
    return (10 - total % 10) % 10


def check_digit_ok(g14: str) -> bool:
    return expected_check_digit(g14[:-1]) == int(g14[-1])


def validate_qualifier(ai: str, value: str) -> None:
    if ai not in engine.AI_ORDER:
        raise ValidationError("qualifier key must look like '22=ABC', '10=LOT1' or '21=SER1'")
    if not QUALIFIER_VALUE_RE.match(value or ''):
        raise ValidationError(f'AI {ai} must be 1-20 characters: letters, digits, "-", "." or "_"')


def validate_new_scope(parent: dict, kind: str, key: str | None) -> str | None:
    if CHILD_KIND[parent['kind']] != kind:
        raise ValidationError(f"a {kind} cannot be created under a {parent['kind']}")
    if kind == 'sku':
        if not re.match(r'^\d{14}$', key or ''):
            raise ValidationError('a SKU needs a 14-digit GTIN as its key')
        if not check_digit_ok(key):
            raise ValidationError(f'GTIN check digit is wrong: the last digit should be {expected_check_digit(key[:-1])}')
    elif kind == 'qualifier':
        ai, _, value = (key or '').partition('=')
        validate_qualifier(ai, value)
        if parent['kind'] == 'qualifier':
            parent_ai = parent['key'].split('=')[0]
            if engine.AI_ORDER.index(ai) <= engine.AI_ORDER.index(parent_ai):
                raise ValidationError(f'qualifiers follow the order 22 → 10 → 21; {ai} cannot sit below {parent_ai}')
    return key
