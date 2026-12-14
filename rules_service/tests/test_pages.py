import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import main  # noqa: E402
import preview  # noqa: E402
import seed  # noqa: E402
import service  # noqa: E402
import templates  # noqa: E402
from store import Store  # noqa: E402


class PageTests(unittest.TestCase):
    ADMIN = 'admin@retail.example'

    def setUp(self):
        self.store = Store(':memory:')
        seed.seed(self.store)
        self.http = main.create_app(self.store).test_client()
        brand = self.store.create_scope('retail', 'brand', 'retail', 'Aurelia', 'Aurelia')
        self.sku = self.store.create_scope('retail', 'sku', brand['id'], '02000001000373', 'Aurelia Water')['id']

    def call(self, method, path, user=ADMIN, **kw):
        return getattr(self.http, method)(path, headers={'X-User': user}, **kw)

    def put_page(self, linktype='recipeInfo', content=None, **extra):
        content = content or {'headline': 'Water bake', 'ingredients': 'water\nsalt', 'steps': 'Mix.\nBake.'}
        return self.call('put', f'/rules-api/tenants/retail/scopes/{self.sku}/pages/{linktype}',
                         json={'content': content, **extra})

    def test_link_types_must_come_from_the_list(self):
        r = self.call('put', f'/rules-api/tenants/retail/scopes/{self.sku}/links',
                      json={'linktype': 'gs1:madeUp', 'href': 'https://e.com', 'title': 'x'})
        self.assertEqual(r.status_code, 400)
        r = self.call('patch', f'/rules-api/tenants/retail/scopes/{self.sku}', json={'rules': {'defaultLinktype': 'pip'}})
        self.assertEqual(r.status_code, 400)

    def test_every_requested_template_is_in_the_catalogue(self):
        wanted = {'pip', 'recipeInfo', 'certificationInfo', 'sustainabilityInfo', 'packagingInfo', 'ingredientsInfo',
                  'nutritionalInfo', 'allergenInfo', 'safetyInfo', 'promotion'}
        meta = self.call('get', '/rules-api/meta').get_json()
        with_template = {t['linktype'].split(':')[1] for t in meta['linkTypes'] if t['template']}
        self.assertTrue(wanted <= with_template)

    def test_saving_a_page_creates_the_link_and_serves_the_page_publicly(self):
        r = self.put_page(language='sv')
        self.assertEqual(r.status_code, 200)
        url = r.get_json()['url']
        self.assertTrue(url.endswith(f'/p/{self.sku}/recipeInfo/sv'))
        view = self.call('get', f'/rules-api/tenants/retail/scopes/{self.sku}').get_json()
        link = next(l for l in view['effective']['links'] if l['linktype'] == 'gs1:recipeInfo')
        self.assertEqual((link['href'], link['language']), (url, 'sv'))
        page = self.http.get(f'/p/{self.sku}/recipeInfo/sv')  # no X-User: public
        self.assertEqual(page.status_code, 200)
        body = page.get_data(as_text=True)
        self.assertIn('Water bake', body)
        self.assertIn('<li>salt</li>', body)
        self.assertNotIn('X-Frame-Options', page.headers)
        self.assertIn("default-src 'none'", page.headers['Content-Security-Policy'])

    def test_saving_again_updates_instead_of_duplicating(self):
        self.put_page()
        self.put_page(content={'headline': 'Second'})
        links = self.call('get', f'/rules-api/tenants/retail/scopes/{self.sku}').get_json()['effective']['links']
        self.assertEqual(len([l for l in links if l['linktype'] == 'gs1:recipeInfo']), 1)
        self.assertIn('Second', self.http.get(f'/p/{self.sku}/recipeInfo').get_data(as_text=True))

    def test_content_is_escaped_and_urls_checked(self):
        self.put_page(content={'headline': '<script>alert(1)</script>', 'ingredients': '<b>x</b>'})
        body = self.http.get(f'/p/{self.sku}/recipeInfo').get_data(as_text=True)
        self.assertNotIn('<script>alert', body)
        self.assertIn('&lt;b&gt;x&lt;/b&gt;', body)
        r = self.put_page('promotion', {'headline': 'Deal', 'cta_url': 'javascript:alert(1)'})
        self.assertEqual(r.status_code, 400)
        r = self.put_page('recipeInfo', {'ingredients': 'no headline'})
        self.assertEqual(r.status_code, 400)

    def test_delete_removes_page_and_link_and_viewers_cannot_write(self):
        self.put_page()
        self.assertEqual(self.call('delete', f'/rules-api/tenants/retail/scopes/{self.sku}/pages/recipeInfo').status_code, 204)
        self.assertEqual(self.http.get(f'/p/{self.sku}/recipeInfo').status_code, 404)
        links = self.call('get', f'/rules-api/tenants/retail/scopes/{self.sku}').get_json()['effective']['links']
        self.assertFalse([l for l in links if l['linktype'] == 'gs1:recipeInfo'])
        self.store.add_member('viewer@retail.example', 'retail', 'viewer')
        self.assertEqual(self.put_page().status_code, 200)
        r = self.call('put', f'/rules-api/tenants/retail/scopes/{self.sku}/pages/recipeInfo', user='viewer@retail.example',
                      json={'content': {'headline': 'x'}})
        self.assertEqual(r.status_code, 403)

    def test_render_endpoint_previews_without_saving(self):
        r = self.call('post', f'/rules-api/tenants/retail/scopes/{self.sku}/pages/safetyInfo/render',
                      json={'content': {'headline': 'Careful'}})
        self.assertIn('Careful', r.get_json()['html'])
        self.assertEqual(self.store.pages('retail', self.sku), [])

    def test_other_tenants_cannot_touch_the_scope(self):
        r = self.call('put', f'/rules-api/tenants/retail/scopes/{self.sku}/pages/recipeInfo', user='admin@othercorp.example',
                      json={'content': {'headline': 'x'}})
        self.assertEqual(r.status_code, 404)


class PreviewCheckTests(unittest.TestCase):
    def test_framing_headers(self):
        self.assertFalse(preview.framing_verdict({'X-Frame-Options': 'DENY'})[0])
        self.assertFalse(preview.framing_verdict({'Content-Security-Policy': "frame-ancestors 'self'"})[0])
        self.assertTrue(preview.framing_verdict({'Content-Security-Policy': "default-src 'self'"})[0])
        self.assertTrue(preview.framing_verdict({})[0])

    def test_private_addresses_are_never_fetched(self):
        with mock.patch('preview.requests.get') as get:
            for url in ('http://127.0.0.1:5000/x', 'http://169.254.169.254/latest', 'http://localhost/', 'ftp://example.com'):
                self.assertIsNone(preview.check(url)['embeddable'])
            get.assert_not_called()

    def test_own_pages_are_always_embeddable(self):
        self.assertTrue(preview.check('http://localhost:8090/p/x/y', 'http://localhost:8090/p/')['embeddable'])


if __name__ == '__main__':
    unittest.main()
