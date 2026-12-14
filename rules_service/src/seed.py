"""Demo data: two tenants (to show isolation), brands, SKUs, inherited and overridden rules."""
from __future__ import annotations

from store import Store


def gtin14(base13: str) -> str:
    digits = [int(c) for c in base13]
    total = sum(d * (3 if i % 2 == 0 else 1) for i, d in enumerate(digits))
    return base13 + str((10 - total % 10) % 10)


DEMO_GTIN = gtin14('0735000000001')
DEMO_GTIN_2 = gtin14('0735000000002')
DEMO_GTIN_EMPTY = gtin14('0735000000003')
DEMO_GTIN_BASIC = gtin14('0735000000004')
DEMO_GTIN_FULL = gtin14('0735000000005')


def seed(store: Store):
    if store.memberships('admin@nordicfoods.example'):
        seed_bakery(store)  # databases seeded by an earlier version still get the newer demo products
        seed_retail(store)
        return
    t = store.create_tenant('Nordic Foods Group', 'nordic')
    store.update_scope('nordic', 'nordic', rules={
        'defaultLinktype': 'gs1:pip', 'fallbackLanguage': 'en',
        'finalFallback': {'href': 'https://nordicfoods.example/products', 'title': 'All Nordic Foods products'}})
    brand = store.create_scope('nordic', 'brand', 'nordic', None, 'Fjord Juice')
    store.add_member('admin@nordicfoods.example', 'nordic', 'corporate_admin')
    store.add_member('anna@nordicfoods.example', 'nordic', 'brand_manager', brand['id'])
    store.add_member('vera@nordicfoods.example', 'nordic', 'viewer', brand['id'])

    def link(scope, lt, title, href, language=None, market=None):
        store.upsert_link('nordic', scope, {'linktype': lt, 'href': href, 'title': title, 'language': language,
                                            'market': market})

    base = 'https://fjordjuice.example'
    link(brand['id'], 'gs1:pip', 'Fjord Juice (English)', base + '/en', 'en')
    link(brand['id'], 'gs1:pip', 'Fjord Juice (svenska)', base + '/sv', 'sv')
    link(brand['id'], 'gs1:pip', 'Fjord Juice Sverige', base + '/se', 'sv', 'SE')
    sku = store.create_scope('nordic', 'sku', brand['id'], DEMO_GTIN, 'Apple Juice 1L')
    link(sku['id'], 'gs1:pip', 'Apple Juice 1L (svenska)', base + '/sv/apple', 'sv')
    link(sku['id'], 'gs1:recipeInfo', 'Apple juice recipes', base + '/recipes/apple', 'en')
    sku2 = store.create_scope('nordic', 'sku', brand['id'], DEMO_GTIN_2, 'Pear Juice 1L')
    store.create_scope('nordic', 'qualifier', sku['id'], '10=LOT2026', 'Lot 2026',
                       {})
    store.upsert_link('nordic', sku2['id'], {'linktype': 'gs1:pip', 'href': base + '/en/pear',
                                             'title': 'Pear Juice 1L', 'language': 'en'})

    seed_bakery(store)
    store.create_tenant('Other Corp', 'other')
    store.add_member('admin@othercorp.example', 'other', 'corporate_admin')
    seed_retail(store)
    return t


def seed_retail(store: Store):
    """An empty tenant to try Bulk import on (products01.csv + product_images.zip)."""
    if store.memberships('admin@retail.example'):
        return
    store.create_tenant('Retail Test Group', 'retail')
    store.update_scope('retail', 'retail', rules={
        'defaultLinktype': 'gs1:pip', 'fallbackLanguage': 'en',
        'finalFallback': {'href': 'https://example.com/products', 'title': 'All products'}})
    store.add_member('admin@retail.example', 'retail', 'corporate_admin')


def seed_bakery(store: Store):
    """Products at different stages of completeness, to demo the guided setup and the score."""
    if any(s['name'] == 'Nordic Bakery' for s in store.scopes('nordic')):
        return
    brand = store.create_scope('nordic', 'brand', 'nordic', None, 'Nordic Bakery')
    base = 'https://nordicbakery.example'

    def link(scope, lt, title, href, language=None):
        store.upsert_link('nordic', scope, {'linktype': lt, 'href': href, 'title': title, 'language': language,
                                            'market': None})

    # No links at all: opens the "Start here" guide, score 0%.
    store.create_scope('nordic', 'sku', brand['id'], DEMO_GTIN_EMPTY, 'Rye Crisps 200g')
    # Product page only: score 40%.
    sku = store.create_scope('nordic', 'sku', brand['id'], DEMO_GTIN_BASIC, 'Seeded Rye Bread 500g')
    link(sku['id'], 'gs1:pip', 'Seeded Rye Bread 500g', base + '/en/seeded-rye', 'en')
    # Nearly complete: score 90%.
    sku = store.create_scope('nordic', 'sku', brand['id'], DEMO_GTIN_FULL, 'Oat Biscuits 300g')
    for lang in ('en', 'sv', 'de'):
        link(sku['id'], 'gs1:pip', 'Oat Biscuits 300g (' + lang + ')', f'{base}/{lang}/oat-biscuits', lang)
    link(sku['id'], 'gs1:recipeInfo', 'Bake with oat biscuits', base + '/en/recipes/oat', 'en')
    link(sku['id'], 'gs1:sustainabilityInfo', 'Our oats and the climate', base + '/en/sustainability', 'en')
    link(sku['id'], 'gs1:certificationInfo', 'Organic certificate', base + '/certificates/organic.pdf')
    link(sku['id'], 'gs1:packagingInfo', 'Recycling the box', base + '/en/packaging', 'en')
