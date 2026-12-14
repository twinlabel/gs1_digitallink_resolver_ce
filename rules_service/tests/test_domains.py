import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

import main  # noqa: E402
import seed  # noqa: E402
from store import Store  # noqa: E402


class DomainGateTests(unittest.TestCase):
    ADMIN = 'admin@retail.example'

    def setUp(self):
        self.store = Store(':memory:')
        seed.seed(self.store)
        self.http = main.create_app(self.store).test_client()
        self.a = self.store.create_scope('retail', 'brand', 'retail', None, 'A', settings={'domain': 'id.a.com'})['id']
        b = self.store.create_scope('retail', 'brand', 'retail', None, 'B')['id']
        self.store.create_scope('retail', 'sku', self.a, '02000001000373', 'A1')
        self.store.create_scope('retail', 'sku', b, '02000001000380', 'B1')
        self.b = b

    def gate(self, host, uri):
        return self.http.get('/rules-api/internal/domain-gate',
                             headers={'X-Original-Host': host, 'X-Original-URI': uri}).status_code

    def test_brand_domain_only_serves_its_own_gtins(self):
        self.assertEqual(self.gate('id.a.com', '/01/02000001000373'), 204)
        self.assertEqual(self.gate('ID.A.com:8080', '/01/02000001000373/10/L1?linkType=gs1:pip'), 204)
        self.assertEqual(self.gate('id.a.com', '/01/02000001000380'), 403)
        self.assertEqual(self.gate('id.a.com', '/01/2000001000380'), 403)  # unpadded GTIN is padded to 14

    def test_other_hosts_and_paths_pass(self):
        self.assertEqual(self.gate('localhost', '/01/02000001000380'), 204)
        self.assertEqual(self.gate('id.a.com', '/'), 204)

    def test_domain_is_unique_across_brands(self):
        r = self.http.patch(f'/rules-api/tenants/retail/scopes/{self.b}', headers={'X-User': self.ADMIN},
                            json={'settings': {'domain': 'id.a.com'}})
        self.assertEqual(r.status_code, 400)


if __name__ == '__main__':
    unittest.main()
