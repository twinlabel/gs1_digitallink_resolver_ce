import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import main  # noqa: E402
import qr  # noqa: E402
import seed  # noqa: E402
from store import Store  # noqa: E402


class QrStyleTests(unittest.TestCase):
    def test_defaults_are_rounded_dots_in_a_circle(self):
        s = qr.validate_style({})
        self.assertEqual((s['dots'], s['frame']), ('rounded', 'circle'))

    def test_rejects_light_on_dark_low_contrast_and_unknown_values(self):
        for bad in ({'fg': '#FFFFFF', 'bg': '#000000'}, {'fg': '#999999', 'bg': '#FFFFFF'},
                    {'dots': 'star'}, {'frameWidth': 0}, {'frameWidth': 9}, {'frameWidth': 2.5}, {'ec': 'L'}, {'fg': 'red'}):
            with self.assertRaises(qr.QrError, msg=bad):
                qr.validate_style(bad)


class QrGuidelineApiTests(unittest.TestCase):
    ADMIN = 'admin@retail.example'

    def setUp(self):
        self.store = Store(':memory:')
        seed.seed(self.store)
        self.http = main.create_app(self.store).test_client()
        self.brand = self.store.create_scope('retail', 'brand', 'retail', None, 'A', settings={'domain': 'id.a.com'})['id']

    def patch(self, sid, settings):
        return self.http.patch(f'/rules-api/tenants/retail/scopes/{sid}', headers={'X-User': self.ADMIN},
                               json={'settings': settings})

    def test_corporate_guideline_is_stored_and_brand_domain_survives_a_qr_change(self):
        r = self.patch('retail', {'qr': {'style': {'dots': 'dots'}, 'enforce': True}})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json['settings']['qr']['style']['dots'], 'dots')
        self.assertTrue(r.json['settings']['qr']['enforce'])
        r = self.patch(self.brand, {'qr': {'style': {}}})
        self.assertEqual(r.json['settings']['domain'], 'id.a.com')
        r = self.patch(self.brand, {'domain': 'id.b.com'})
        self.assertIn('qr', r.json['settings'])  # editing the domain keeps the guideline
        r = self.patch(self.brand, {'qr': None})
        self.assertNotIn('qr', r.json['settings'])

    def test_bad_style_and_wrong_level_are_refused(self):
        self.assertEqual(self.patch(self.brand, {'qr': {'style': {'fg': '#FFFFFF', 'bg': '#000000'}}}).status_code, 400)
        sku = self.store.create_scope('retail', 'sku', self.brand, '02000001000373', 'A1')['id']
        self.assertEqual(self.patch(sku, {'qr': {'style': {}}}).status_code, 400)
