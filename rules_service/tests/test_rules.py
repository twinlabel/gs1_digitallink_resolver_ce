import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import engine  # noqa: E402
import service  # noqa: E402
from store import Store  # noqa: E402


def make_world():
    """tenant(defaults) -> brand(sv, sv+SE, en) -> sku(override sv) -> qualifier lot."""
    s = Store(':memory:')
    s.create_tenant('Corp', 't1')
    s.update_scope('t1', 't1', rules={'defaultLinktype': 'gs1:pip', 'fallbackLanguage': 'en'})
    brand = s.create_scope('t1', 'brand', 't1', None, 'Brand')
    sku = s.create_scope('t1', 'sku', brand['id'], '07350000000014', 'Juice')

    def link(scope, title, language=None, market=None, lt='gs1:pip'):
        s.upsert_link('t1', scope['id'], {'linktype': lt, 'href': f'https://x.example/{title}', 'title': title,
                                          'language': language, 'market': market})
    return s, brand, sku, link


def by_id(s):
    return service.index(s.scopes('t1'))


class CompilerTests(unittest.TestCase):
    def test_inheritance_nearest_wins_and_remembers_origin(self):
        s, brand, sku, link = make_world()
        link(brand, 'brand-sv', 'sv')
        link(sku, 'sku-sv', 'sv')
        link(brand, 'brand-en', 'en')
        eff = engine.effective(service.chain_of(by_id(s), sku['id']))
        links = {l['title']: l for l in eff['links']}
        self.assertEqual(set(links), {'sku-sv', 'brand-en'})  # sku overrides brand for (pip, sv, -)
        self.assertFalse(links['sku-sv']['inherited'])
        self.assertEqual(links['brand-en']['origin_name'], 'Brand')
        self.assertTrue(eff['rules']['defaultLinktype']['inherited'])
        self.assertEqual(eff['rules']['defaultLinktype']['origin_name'], 'Corp')

    def test_compile_language_market_and_fallback_language(self):
        s, brand, sku, link = make_world()
        link(brand, 'sv', 'sv')
        link(brand, 'se', 'sv', 'SE')
        link(brand, 'en', 'en')
        entry = engine.build_entry(service.chain_of(by_id(s), sku['id']))
        links = {l['title']: l for l in entry['links']}
        self.assertEqual(links['se']['context'], ['SE'])
        self.assertEqual(links['se']['hreflang'], ['sv'])
        self.assertEqual(links['en']['hreflang'], ['en', 'und'])  # fallback language promoted to 'und'
        self.assertEqual(entry['anchor'], '/01/07350000000014')
        titles = [l['title'] for l in entry['links']]
        self.assertLess(titles.index('sv'), titles.index('se'))  # market-less first: resolver takes the first match
        self.assertEqual(engine.blocking(engine.validate_entries([entry])), [])

    def test_final_fallback_becomes_und_link(self):
        s, brand, sku, link = make_world()
        s.update_scope('t1', 't1', rules={'defaultLinktype': 'gs1:pip',
                                          'finalFallback': {'href': 'https://x.example/all', 'title': 'All'}})
        link(brand, 'sv', 'sv')
        entry = engine.build_entry(service.chain_of(by_id(s), sku['id']))
        fb = [l for l in entry['links'] if l['title'] == 'All'][0]
        self.assertEqual(fb['hreflang'], ['und'])
        self.assertEqual(entry['links'][-1]['title'], 'All')  # last => becomes gs1:defaultLink
        self.assertEqual(engine.blocking(engine.validate_entries([entry])), [])

    def test_hash_is_stable_and_private_keys_stripped(self):
        s, brand, sku, link = make_world()
        link(brand, 'en', 'en')
        chain = service.chain_of(by_id(s), sku['id'])
        a, b = engine.build_entry(chain), engine.build_entry(chain)
        self.assertEqual(engine.content_hash([a]), engine.content_hash([b]))
        self.assertNotIn('_ref', engine.public_entry(a)['links'][0])


class ConflictTests(unittest.TestCase):
    def issues(self, s, sku):
        return engine.validate_entries(service.sku_entries(by_id(s), sku['id']))

    def test_no_fallback_for_visitor_without_language_is_blocked(self):
        s, brand, sku, link = make_world()
        s.update_scope('t1', 't1', rules={'defaultLinktype': 'gs1:pip'})  # no fallback language
        link(brand, 'sv', 'sv')
        link(brand, 'de', 'de')
        errors = engine.blocking(self.issues(s, sku))
        self.assertEqual([i['code'] for i in errors], ['no-fallback'])
        self.assertIn('"de" and "sv"', errors[0]['message'].replace('"sv" and "de"', '"de" and "sv"'))
        self.assertEqual(len(errors[0]['refs']), 2)  # points at the conflicting links

    def test_unlisted_language_is_only_a_warning(self):
        s, brand, sku, link = make_world()
        link(brand, 'sv', 'sv')
        link(brand, 'en', 'en')  # fallback language en => single answer for everybody configured
        issues = self.issues(s, sku)
        self.assertEqual(engine.blocking(issues), [])
        self.assertEqual([i['code'] for i in issues], ['unlisted'])
        self.assertEqual(len(engine.blocking(issues, strict=True)), 1)

    def test_market_specific_link_leaks_outside_market_warning(self):
        s, brand, sku, link = make_world()
        link(brand, 'se', 'sv', 'SE')
        link(brand, 'en', 'en')
        codes = {i['code'] for i in self.issues(s, sku)}
        self.assertIn('market-leak', codes)

    def test_missing_default_link_and_linktype(self):
        s, brand, sku, link = make_world()
        link(brand, 'recipe', 'en', lt='gs1:recipeInfo')  # default is pip but only recipeInfo exists
        self.assertEqual([i['code'] for i in self.issues(s, sku)], ['no-default-link'])
        s.update_scope('t1', 't1', rules={})
        self.assertEqual([i['code'] for i in self.issues(s, sku)], ['no-default-linktype'])

    def test_overlapping_qualifier_entries_blocked(self):
        s, brand, sku, link = make_world()
        link(brand, 'en', 'en')
        lot = s.create_scope('t1', 'qualifier', sku['id'], '10=L1', 'L1')
        s.create_scope('t1', 'qualifier', lot['id'], '21=S1', 'S1')
        self.assertIn('ambiguous-qualifiers', {i['code'] for i in engine.blocking(self.issues(s, sku))})

    def test_qualifier_order_enforced(self):
        s, brand, sku, link = make_world()
        lot = s.create_scope('t1', 'qualifier', sku['id'], '10=L1', 'L1')
        with self.assertRaises(service.ValidationError):
            service.validate_new_scope(lot, 'qualifier', '22=V1')


class SimulatorTests(unittest.TestCase):
    def setUp(self):
        s, brand, sku, link = make_world()
        link(brand, 'sv', 'sv')
        link(brand, 'se', 'sv', 'SE')
        link(brand, 'en', 'en')
        self.s, self.sku = s, sku
        self.entries = service.sku_entries(by_id(s), sku['id'])

    def run_scan(self, **req):
        return engine.simulate(self.entries, req)

    def test_swedish_phone_in_sweden(self):
        r = self.run_scan(languages=['sv-SE', 'sv'], market='SE')
        self.assertEqual((r['status'], r['location']), (307, 'https://x.example/se'))
        self.assertEqual([s['title'] for s in r['steps']][0], 'Read the request')
        self.assertEqual(len(r['steps']), 4)

    def test_swedish_phone_elsewhere_and_unknown_language(self):
        self.assertEqual(self.run_scan(languages=['sv'], market='NO')['location'], 'https://x.example/sv')
        self.assertEqual(self.run_scan(languages=['und'], market=None)['location'], 'https://x.example/en')
        # Resolver CE v3 limitation: matching by media type (rule 7) comes before the 'und' fallback (rule 8)
        self.assertEqual(self.run_scan(languages=['ja'], market='JP')['status'], 300)

    def test_full_list_and_unknown_linktype(self):
        self.assertEqual(self.run_scan(linktype='all')['kind'], 'linkset')
        self.assertEqual(self.run_scan(linktype='gs1:recipeInfo')['status'], 404)

    def test_highlight_path_in_graph(self):
        view = service.simulate_scope(by_id(self.s), self.sku['id'], {'languages': 'sv', 'market': 'SE'})
        self.assertEqual([i.split(':')[0] for i in view['highlight']],
                         ['scope', 'request', 'lt', 'lang', 'mkt', 'link', 'outcome'])


class ApiTests(unittest.TestCase):
    """Roles and tenant isolation, with a fake Data Entry client."""

    class FakeClient:
        def __init__(self):
            self.docs, self.posts = {}, 0

        def read(self, anchor):
            return (200, {'data': self.docs[anchor]}) if anchor in self.docs else (404, {})

        def delete(self, anchor):
            return 200 if self.docs.pop(anchor, None) else 404

        def create(self, payload):
            self.posts += 1
            for e in payload:
                self.docs.setdefault(e['anchor'], []).append(e)
            return 201, ''

    def setUp(self):
        import main
        self.store = Store(':memory:')
        import seed
        seed.seed(self.store)
        self.client = self.FakeClient()
        self.http = main.create_app(self.store, self.client).test_client()
        self.gtin = seed.DEMO_GTIN

    def call(self, method, path, user, **kw):
        return getattr(self.http, method)('/rules-api' + path, headers={'X-User': user}, **kw)

    def sku_id(self):
        return next(s['id'] for s in self.store.scopes('nordic') if s['kind'] == 'sku' and s['key'] == self.gtin)

    def test_tenant_isolation(self):
        self.assertEqual(self.call('get', '/tenants/nordic/tree', 'admin@othercorp.example').status_code, 404)
        self.assertEqual(self.call('get', '/tenants/nordic/tree', 'admin@nordicfoods.example').status_code, 200)

    def test_viewer_cannot_write_manager_can(self):
        path = f'/tenants/nordic/scopes/{self.sku_id()}/links'
        link = {'linktype': 'gs1:pip', 'href': 'https://x.example', 'title': 'T', 'language': 'de'}
        self.assertEqual(self.call('put', path, 'vera@nordicfoods.example', json=link).status_code, 403)
        self.assertEqual(self.call('put', path, 'anna@nordicfoods.example', json=link).status_code, 200)

    def test_strict_mode_blocks_unlisted_language_choice(self):
        import main
        path = f'/tenants/nordic/scopes/{self.sku_id()}/publish'
        r = self.call('post', path, 'anna@nordicfoods.example', json={})
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.client.posts, 0)
        main.STRICT = False
        self.addCleanup(setattr, main, 'STRICT', True)

    def test_publish_is_idempotent_and_detects_drift(self):
        import main
        main.STRICT = False
        self.addCleanup(setattr, main, 'STRICT', True)
        path = f'/tenants/nordic/scopes/{self.sku_id()}'
        r = self.call('post', path + '/publish', 'anna@nordicfoods.example', json={})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()['results'][0]['result'], 'published')
        r = self.call('post', path + '/publish', 'anna@nordicfoods.example', json={})
        self.assertEqual(r.get_json()['results'][0]['result'], 'unchanged')
        self.assertEqual(self.client.posts, 1)
        # someone edits the resolver directly
        self.client.docs['/01/' + self.gtin][0]['links'].append(
            {'linktype': 'gs1:pip', 'href': 'https://evil.example', 'title': 'x', 'type': 'text/html',
             'hreflang': ['de']})
        st = self.call('get', path + '/status', 'anna@nordicfoods.example').get_json()[0]
        self.assertEqual(st['state'], 'drifted')
        self.assertEqual(st['changes'][0]['kind'], 'edited-outside-layer')
        r = self.call('post', path + '/publish', 'anna@nordicfoods.example', json={})
        self.assertEqual(r.status_code, 409)
        r = self.call('post', path + '/publish', 'anna@nordicfoods.example', json={'force': True})
        self.assertEqual(r.status_code, 200)

    def test_publish_blocked_on_conflict(self):
        self.store.update_scope('nordic', 'nordic', rules={'defaultLinktype': 'gs1:pip'})
        brand = next(s for s in self.store.scopes('nordic') if s['kind'] == 'brand')
        self.store.upsert_link('nordic', brand['id'], {'linktype': 'gs1:pip', 'href': 'https://x.example/de',
                                                       'title': 'de', 'language': 'de'})
        r = self.call('post', f'/tenants/nordic/scopes/{self.sku_id()}/publish', 'anna@nordicfoods.example', json={})
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.client.posts, 0)


if __name__ == '__main__':
    unittest.main()
