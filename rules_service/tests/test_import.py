import io
import json
import os
import sys
import unittest
import zipfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import main  # noqa: E402
import seed  # noqa: E402
import service  # noqa: E402
from store import Store  # noqa: E402

PNG = b'\x89PNG\r\n\x1a\n' + b'0' * 20
HEADER = 'sku,gtin,title,brand,category,net_content,description,country_of_origin,price_eur,image_url,pip_url,gs1_digital_link\n'
ROWS = (
    'S1,2000001000373,Bluebrook Water 500 ml,Bluebrook,Beverages,500 ml,Fizzy,DE,3.44,2000001000373.png,'
    'https://example.com/p/1,https://id.example.com/01/2000001000373\n'
    'S2,2000001000748,Aurelia Water 330 ml,Aurelia,Beverages,330 ml,Fizzy,ES,3.24,missing.png,'
    'https://example.com/p/2,https://id.example.com/01/2000001000748\n')


def zip_of(files: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


class ImportTests(unittest.TestCase):
    ADMIN = 'admin@retail.example'

    def setUp(self):
        self.store = Store(':memory:')
        seed.seed(self.store)
        self.http = main.create_app(self.store).test_client()

    def post(self, user=ADMIN, csv=HEADER + ROWS, images=None, **form):
        data = {'csv': (io.BytesIO(csv.encode()), 'p.csv'), 'create_brands': '1', **form}
        if images is not None:
            data['images'] = (io.BytesIO(images), 'i.zip')
        return self.http.post('/rules-api/tenants/retail/import', headers={'X-User': user}, data=data,
                              content_type='multipart/form-data')

    def by_id(self):
        return service.index(self.store.scopes('retail'))

    def test_dry_run_changes_nothing_and_reports_rows(self):
        body = self.post(images=zip_of({'images/2000001000373.png': PNG})).get_json()
        self.assertEqual(body['counts'], {'create': 2, 'update': 0, 'error': 0})
        self.assertEqual([r['image'] for r in body['rows']], [True, False])
        self.assertIn('image missing.png is not in the ZIP', body['rows'][1]['notes'])
        self.assertEqual(sorted(b['name'] for b in body['brands']), ['Aurelia', 'Bluebrook'])
        self.assertEqual([s for s in self.by_id().values() if s['kind'] != 'tenant'], [])

    def test_apply_creates_brands_products_pip_link_and_image(self):
        r = self.post(images=zip_of({'images/2000001000373.png': PNG}), apply='1',
                      domains=json.dumps({'Bluebrook': 'https://ID.Bluebrook.com/'}))
        self.assertEqual(r.status_code, 200)
        by_id = self.by_id()
        sku = next(s for s in by_id.values() if s['key'] == '02000001000373')  # GTIN-13 padded to 14
        self.assertEqual(sku['name'], 'Bluebrook Water 500 ml')
        self.assertEqual(sku['settings']['country_of_origin'], 'DE')
        pip = self.store.get_scope('retail', sku['id'])['links'][0]
        self.assertEqual((pip['linktype'], pip['href'], pip['language'], pip['market']),
                         ('gs1:pip', 'https://example.com/p/1', None, None))
        self.assertEqual(self.store.get_image('retail', sku['id'])['mime'], 'image/png')
        # The Digital Link is generated from the brand domain, never taken from the CSV column.
        self.assertEqual(service.digital_link(by_id, sku['id']), 'https://id.bluebrook.com/01/02000001000373')
        other = next(s for s in by_id.values() if s['key'] == '02000001000748')
        self.assertIsNone(service.digital_link(by_id, other['id']))  # Aurelia has no domain yet

    def test_imported_products_pass_the_publish_checks(self):
        self.post(apply='1')
        by_id = self.by_id()
        for sku in (s for s in by_id.values() if s['kind'] == 'sku'):
            self.assertEqual(service.scope_view(by_id, sku['id'])['documentIssues'], [])

    def test_import_twice_updates_instead_of_duplicating(self):
        self.post(apply='1')
        body = self.post(apply='1').get_json()
        self.assertEqual(body['counts'], {'create': 0, 'update': 2, 'error': 0})
        self.assertEqual(len([s for s in self.by_id().values() if s['kind'] == 'sku']), 2)

    def test_bad_rows_are_reported_and_skipped(self):
        csv = HEADER + ROWS + 'S3,12,Short,Bluebrook,,,,,,,ftp://x,\nS4,2000001000373,Dup,Bluebrook,,,,,,,,\n'
        body = self.post(csv=csv, apply='1').get_json()
        self.assertEqual(body['counts'], {'create': 2, 'update': 0, 'error': 2})
        self.assertIn('GTIN must be 8, 12, 13 or 14 digits', body['rows'][2]['problems'])
        self.assertIn('duplicate GTIN in this file', body['rows'][3]['problems'])

    def test_gtin_owned_by_another_tenant_is_rejected(self):
        csv = HEADER + f'S1,{seed.DEMO_GTIN},Clash,Bluebrook,,,,,,,,\n'
        body = self.post(csv=csv).get_json()
        self.assertIn('this GTIN is already managed by another tenant', body['rows'][0]['problems'])

    def test_roles_and_isolation(self):
        self.assertEqual(self.post(user='admin@nordicfoods.example').status_code, 404)  # not a member of 'retail'
        self.store.add_member('vera@retail.example', 'retail', 'viewer')
        self.assertEqual(self.post(user='vera@retail.example').status_code, 403)

    def test_rejects_non_zip_and_missing_columns(self):
        self.assertEqual(self.post(images=b'not a zip').status_code, 400)
        self.assertEqual(self.post(csv='gtin,title\n1,2\n').status_code, 400)

    def test_domain_validation_and_brand_setting(self):
        self.post(apply='1')
        brand = next(s for s in self.by_id().values() if s['name'] == 'Aurelia')
        patch = lambda d: self.http.patch(f"/rules-api/tenants/retail/scopes/{brand['id']}",
                                          headers={'X-User': self.ADMIN}, json={'settings': {'domain': d}})
        self.assertEqual(patch('id.aurelia.com/path').status_code, 400)
        self.assertEqual(patch('Id.Aurelia.com').get_json()['settings'], {'domain': 'id.aurelia.com'})

    def test_wrong_check_digit_is_an_error(self):
        bad = HEADER + 'S1,2000001000374,Bad,Bluebrook,,,,,,,,\n'
        row = self.post(csv=bad).get_json()['rows'][0]
        self.assertEqual(row['action'], 'error')
        self.assertIn('GTIN check digit is wrong (should end in 3)', row['problems'])

    def test_qualifier_rows_create_the_22_10_21_levels(self):
        csv = ('gtin,title,brand,pip_url,variant,batch,serial\n'
               '2000001000373,Water,Bluebrook,,,,\n'          # the product row can come after its batches
               '2000001000373,,Bluebrook,https://e.com/lot,,LOT1,\n'
               '2000001000373,,Bluebrook,,V2,LOT1,SER9\n'
               '2000001000373,,Bluebrook,,,,\n'
               '2000001000373,,Bluebrook,,,LOT/1,\n'
               '2000001000748,,Bluebrook,,,L1,\n')
        rows = self.post(csv=csv).get_json()['rows']
        self.assertEqual([r['action'] for r in rows], ['create', 'create', 'create', 'error', 'error', 'error'])
        self.assertIn('duplicate GTIN in this file', rows[3]['problems'])
        self.assertTrue(any('AI 10' in p for p in rows[4]['problems']))
        self.assertTrue(any('does not exist' in p for p in rows[5]['problems']))
        csv = '\n'.join([csv.split('\n')[0]] + [csv.split('\n')[i] for i in (2, 1, 3)]) + '\n'
        self.post(csv=csv, apply='1')
        by_id = self.by_id()
        keys = sorted(s['key'] for s in by_id.values() if s['kind'] == 'qualifier')
        self.assertEqual(keys, ['10=LOT1', '10=LOT1', '21=SER9', '22=V2'])
        lot = next(s for s in by_id.values() if s['key'] == '10=LOT1' and by_id[s['parent_id']]['kind'] == 'sku')
        self.assertEqual(self.store.get_scope('retail', lot['id'])['links'][0]['href'], 'https://e.com/lot')
        self.assertEqual(service.digital_link(by_id, next(s['id'] for s in by_id.values() if s['key'] == '21=SER9')),
                         None)  # no brand domain set: nothing generated


if __name__ == '__main__':
    unittest.main()
