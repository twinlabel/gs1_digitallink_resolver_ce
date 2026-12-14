"""Product import: a CSV of products plus an optional ZIP of images, applied to one tenant.

`run(..., apply=False)` is a dry run that reports what would happen per row; `apply=True` does it.
Brands are matched by name (case-insensitive). The CSV's `gs1_digital_link` column is ignored on purpose:
the Digital Link is generated from the brand's own resolver domain (see service.digital_link).
Each product gets a language-neutral gs1:pip link from `pip_url`.
Optional columns `variant` (AI 22), `batch` (AI 10) and `serial` (AI 21) make a row a qualifier level below the
product with that GTIN (which must exist or be in the same file); `pip_url` then applies to that level.
# TODO (coming): CSV import at scale (background jobs, progress), and more columns/link types.
"""
from __future__ import annotations

import csv
import io
import os
import re
import zipfile

import service

REQUIRED = ('gtin', 'title', 'brand')
MAX_ROWS = 2000
MAX_IMAGE_BYTES = 2_000_000
MAX_ZIP_BYTES = 60_000_000
# Language-neutral on purpose: an English-only page leaves other languages with a 300 choice, which strict mode blocks.
PIP_LANGUAGE = None
MAGIC = ((b'\x89PNG\r\n\x1a\n', 'image/png'), (b'\xff\xd8\xff', 'image/jpeg'), (b'RIFF', 'image/webp'))


class ImportError_(ValueError):
    pass


gtin14 = service.gtin14
check_digit_ok = service.check_digit_ok
QUAL_COLUMNS = (('22', 'variant', 'Variant'), ('10', 'batch', 'Batch'), ('21', 'serial', 'Serial'))


def qualifier_chain(row: dict) -> list[tuple[str, str, str]]:
    """[(ai, value, label)] for the variant / batch / serial columns that are filled in, in 22 -> 10 -> 21 order."""
    return [(ai, row[col], label) for ai, col, label in QUAL_COLUMNS if row.get(col)]


def find_qualifier(by_id: dict, sku: dict | None, chain) -> dict | None:
    node = sku
    for ai, value, _ in chain:
        if node is None:
            return None
        node = next((c for c in by_id.values() if c['parent_id'] == node['id'] and c['kind'] == 'qualifier'
                     and c['key'] == f'{ai}={value}'), None)
    return node


def parse_csv(data: bytes) -> list[dict]:
    try:
        text = data.decode('utf-8-sig')
    except UnicodeDecodeError:
        raise ImportError_('the CSV must be UTF-8 encoded')
    reader = csv.DictReader(io.StringIO(text))
    cols = [(c or '').strip().lower() for c in (reader.fieldnames or [])]
    missing = [c for c in REQUIRED if c not in cols]
    if missing:
        raise ImportError_(f"the CSV needs the columns: {', '.join(REQUIRED)} (missing: {', '.join(missing)})")
    rows = [{(k or '').strip().lower(): (v or '').strip() for k, v in r.items()} for r in reader]
    if len(rows) > MAX_ROWS:
        raise ImportError_(f'at most {MAX_ROWS} rows per import')
    return rows


def read_images(data: bytes | None) -> dict[str, tuple[str, bytes]]:
    """file name -> (mime, bytes). Only PNG/JPEG/WebP; the name is the last path segment."""
    if not data:
        return {}
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise ImportError_('the images file is not a valid ZIP')
    infos = [i for i in zf.infolist() if not i.is_dir()]
    if sum(i.file_size for i in infos) > MAX_ZIP_BYTES:
        raise ImportError_('the images ZIP is too large when unpacked')
    out = {}
    for info in infos:
        name = os.path.basename(info.filename)
        if info.file_size > MAX_IMAGE_BYTES or name.startswith('.'):
            continue
        blob = zf.read(info)
        mime = next((m for sig, m in MAGIC if blob.startswith(sig)), None)
        if mime and (mime != 'image/webp' or blob[8:12] == b'WEBP'):
            out[name.lower()] = (mime, blob)
    return out


def run(store, tenant_id: str, by_id: dict, csv_bytes: bytes, zip_bytes: bytes | None, domains: dict,
        create_brands: bool, can_write, is_admin: bool, apply: bool) -> dict:
    """`can_write(brand_id)` says whether the caller may change that brand; `is_admin` allows new brands."""
    rows = parse_csv(csv_bytes)
    images = read_images(zip_bytes)
    root = by_id[tenant_id]
    brands = {s['name'].lower(): s for s in by_id.values() if s['kind'] == 'brand'}
    skus = {s['key']: s for s in by_id.values() if s['kind'] == 'sku'}
    domains = {k.strip().lower(): service.normalise_domain(v) for k, v in (domains or {}).items()}
    for key, d in domains.items():
        owner = store.domain_owner(d) if d else None
        if owner and owner['id'] != (brands.get(key) or {}).get('id'):
            raise service.ValidationError(f"the domain {d} already belongs to another brand")
    seen, report, brand_rows = set(), [], {}
    file_gtins = {gtin14(r.get('gtin')) for r in rows if not qualifier_chain(r)}

    for n, row in enumerate(rows, start=2):  # row 1 is the header
        problems = []
        g = gtin14(row.get('gtin'))
        brand_name = row.get('brand', '').strip()
        chain = qualifier_chain(row)
        for ai, value, _ in chain:
            try:
                service.validate_qualifier(ai, value)
            except service.ValidationError as e:
                problems.append(str(e))
        if not g:
            problems.append('GTIN must be 8, 12, 13 or 14 digits')
        else:
            if not check_digit_ok(g):
                problems.append(f'GTIN check digit is wrong (should end in {service.expected_check_digit(g[:-1])})')
            ident = (g, tuple((ai, v) for ai, v, _ in chain))
            if ident in seen:
                problems.append('duplicate GTIN in this file' if not chain else 'duplicate row in this file')
            seen.add(ident)
            if g not in skus and store.gtin_taken(g):
                problems.append('this GTIN is already managed by another tenant')
            if chain and g not in skus and g not in file_gtins:
                problems.append('this product does not exist: add a row for the GTIN without variant/batch/serial')
        if not row.get('title') and not chain:
            problems.append('title is required')
        pip = row.get('pip_url', '')
        if pip and not re.match(r'^https?://', pip):
            problems.append('pip_url must be an http(s) URL')
        brand = brands.get(brand_name.lower())
        if not brand_name:
            problems.append('brand is required')
        elif brand and not can_write(brand['id']):
            problems.append(f'you cannot change brand {brand["name"]}')
        elif not brand and not (create_brands and is_admin):
            problems.append(f'brand {brand_name} does not exist' +
                            ('' if is_admin else ' (only a corporate admin can create brands)'))
        existing = skus.get(g) if g else None
        found = find_qualifier(by_id, existing, chain) if chain else existing
        if existing and brand and existing['parent_id'] != brand['id']:
            problems.append('this GTIN already belongs to a different brand')
        image_name = os.path.basename(row.get('image_url', '')).lower()
        has_image = image_name in images
        notes = []
        if image_name and images and not has_image:
            notes.append(f'image {image_name} is not in the ZIP')
        elif image_name and not images:
            notes.append('no images ZIP supplied')
        brand_rows.setdefault(brand_name.lower(), {'name': brand_name, 'exists': bool(brand), 'rows': 0})['rows'] += 1
        report.append({'row': n, 'gtin': g, 'sku': row.get('sku'), 'title': row.get('title'), 'brand': brand_name,
                       'qualifiers': '/'.join(f'{ai}/{v}' for ai, v, _ in chain),
                       'action': 'error' if problems else ('update' if found else 'create'),
                       'problems': problems, 'notes': notes, 'image': has_image})

    brand_report = []
    for key, b in brand_rows.items():
        have = brands.get(key)
        domain = domains.get(key) or ((have or {}).get('settings') or {}).get('domain')
        brand_report.append({**b, 'domain': domain})

    if apply:
        _apply(store, tenant_id, root, rows, report, brands, skus, domains, images, can_write)
    counts = {a: sum(1 for r in report if r['action'] == a) for a in ('create', 'update', 'error')}
    return {'applied': apply, 'counts': counts, 'rows': report, 'brands': brand_report}


def _apply(store, tenant_id, root, rows, report, brands, skus, domains, images, can_write):
    for key, domain in domains.items():
        brand = brands.get(key)
        if brand and domain and can_write(brand['id']):
            store.update_scope(tenant_id, brand['id'], settings={**brand['settings'], 'domain': domain})
    ordered = sorted(zip(rows, report), key=lambda p: bool(qualifier_chain(p[0])))  # products before their batches
    for row, rep in ordered:
        if rep['action'] == 'error':
            continue
        chain = qualifier_chain(row)
        key = row['brand'].strip().lower()
        brand = brands.get(key)
        if brand is None:
            brand = store.create_scope(tenant_id, 'brand', root['id'], None, row['brand'].strip(),
                                       settings={'domain': domains[key]} if domains.get(key) else None)
            brands[key] = brand
        if chain:
            _apply_qualifiers(store, tenant_id, skus[rep['gtin']], chain, row, rep)
            continue
        image_name = os.path.basename(row.get('image_url', '')).lower()
        settings = service.validate_settings('sku', {**row, 'image_name': image_name if rep['image'] else ''})
        sku = skus.get(rep['gtin'])
        if sku is None:
            sku = store.create_scope(tenant_id, 'sku', brand['id'], rep['gtin'], row['title'], settings=settings)
            skus[rep['gtin']] = sku
        else:
            store.update_scope(tenant_id, sku['id'], name=row['title'], settings=settings)
        rep['sku_id'] = sku['id']  # lets the UI publish exactly this batch
        if row.get('pip_url'):
            link = service.validate_link({'linktype': 'gs1:pip', 'href': row['pip_url'], 'title': row['title'],
                                          'language': PIP_LANGUAGE})
            store.upsert_link(tenant_id, sku['id'], link)
        if rep['image']:
            store.set_image(tenant_id, sku['id'], *images[image_name])


def _apply_qualifiers(store, tenant_id, sku, chain, row, rep):
    """Create the 22 -> 10 -> 21 levels below the product that the row names; the pip link goes on the deepest one."""
    rep['sku_id'] = sku['id']
    parent_id = sku['id']
    node = None
    for i, (ai, value, label) in enumerate(chain):
        key = f'{ai}={value}'
        node = next((c for c in store.scopes(tenant_id) if c['parent_id'] == parent_id and c['kind'] == 'qualifier'
                     and c['key'] == key), None)
        leaf = i == len(chain) - 1
        name = (row.get('title') if leaf and row.get('title') else f'{label} {value}')
        if node is None:
            node = store.create_scope(tenant_id, 'qualifier', parent_id, key, name)
        elif leaf and row.get('title'):
            store.update_scope(tenant_id, node['id'], name=name)
        parent_id = node['id']
    if row.get('pip_url'):
        link = service.validate_link({'linktype': 'gs1:pip', 'href': row['pip_url'],
                                      'title': row.get('title') or f"Product page {chain[-1][1]}", 'language': PIP_LANGUAGE})
        store.upsert_link(tenant_id, node['id'], link)
