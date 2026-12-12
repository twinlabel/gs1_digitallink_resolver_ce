"""Conformance: the simulator must answer exactly like the real resolver container.

Needs the stack running (docker compose up -d). Set RESOLVER_URL / SESSION_TOKEN to override
http://localhost:8080 / secret. Skipped automatically when the resolver is not reachable.
"""
import itertools
import os
import sys
import unittest

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import engine  # noqa: E402
import publisher  # noqa: E402
import seed  # noqa: E402
import service  # noqa: E402
from store import Store  # noqa: E402

RESOLVER = os.environ.get('RESOLVER_URL', 'http://localhost:8080')
TOKEN = os.environ.get('SESSION_TOKEN', 'secret')
GTIN = seed.gtin14('0735000000411')


def resolver_up() -> bool:
    try:
        return requests.get(RESOLVER + '/api/heartbeat', timeout=3).status_code == 200
    except requests.RequestException:
        return False


@unittest.skipUnless(resolver_up(), 'resolver not running on ' + RESOLVER)
class ConformanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        s = Store(':memory:')
        s.create_tenant('Corp', 't1')
        s.update_scope('t1', 't1', rules={'defaultLinktype': 'gs1:pip', 'fallbackLanguage': 'en'})
        brand = s.create_scope('t1', 'brand', 't1', None, 'Brand')
        sku = s.create_scope('t1', 'sku', brand['id'], GTIN, 'Conformance juice')
        s.create_scope('t1', 'qualifier', sku['id'], '10=LOT1', 'Lot 1')

        def link(scope, title, language=None, market=None, lt='gs1:pip'):
            s.upsert_link('t1', scope['id'], {'linktype': lt, 'href': 'https://c.example/' + title, 'title': title,
                                              'language': language, 'market': market})
        link(brand, 'en', 'en')
        link(brand, 'sv', 'sv')
        link(brand, 'sv-se', 'sv', 'SE')
        link(brand, 'de-de', 'de', 'DE')
        link(brand, 'recipe-en', 'en', lt='gs1:recipeInfo')
        link(sku, 'sku-sv', 'sv')  # SKU-level override of the brand's Swedish link
        cls.by_id = service.index(s.scopes('t1'))
        cls.sku_id = sku['id']
        cls.entries = service.sku_entries(cls.by_id, sku['id'])
        cls.client = publisher.DataEntryClient(RESOLVER + '/api', TOKEN)
        cls.client.delete('/01/' + GTIN)
        code, text = cls.client.create([engine.public_entry(e) for e in cls.entries])
        assert code in (200, 201), text

    @classmethod
    def tearDownClass(cls):
        cls.client.delete('/01/' + GTIN)

    def real(self, path, languages, market, linktype):
        headers = {'Accept': 'text/html'}
        if languages != ['und']:
            headers['Accept-Language'] = ','.join(languages)
        params = {}
        if market:
            params['context'] = market
        if linktype:
            params['linkType'] = linktype
        return requests.get(RESOLVER + '/01/' + GTIN + path, headers=headers, params=params, allow_redirects=False)

    def test_simulator_matches_resolver(self):
        languages = [['sv-SE', 'sv'], ['sv'], ['en'], ['de'], ['ja'], ['und'], ['fr', 'en']]
        markets = [None, 'SE', 'DE', 'NO']
        linktypes = [None, 'gs1:pip', 'gs1:recipeInfo', 'gs1:certificationInfo']
        paths = [('', []), ('/10/LOT1', [('10', 'LOT1')]), ('/10/OTHER', [('10', 'OTHER')])]
        checked = 0
        for (path, quals), langs, market, lt in itertools.product(paths, languages, markets, linktypes):
            request = {'languages': langs, 'market': market, 'linktype': lt, 'qualifiers': quals}
            sim = engine.simulate(self.entries, request)
            real = self.real(path, langs, market, lt)
            label = f'{path or "/"} lang={langs} market={market} linktype={lt}'
            self.assertEqual(sim['status'], real.status_code, label)
            if sim['status'] == 307:
                # the resolver forwards the request's query string (linkType, context) onto the target URL
                self.assertEqual(sim['location'], real.headers['Location'].split('?')[0], label)
            checked += 1
        self.assertEqual(checked, 336)

    def test_compiled_links_round_trip_through_data_entry(self):
        status, body = self.client.read('/01/' + GTIN)
        live = sorted(json_dump(engine.normalise_entry(e)) for e in body['data'])
        want = sorted(json_dump(engine.normalise_entry(engine.public_entry(e))) for e in self.entries)
        self.assertEqual(live, want)


def json_dump(value):
    import json
    return json.dumps(value, sort_keys=True)


if __name__ == '__main__':
    unittest.main()
