"""Product import: a CSV of products plus an optional ZIP of images, applied to one tenant.

`run(..., apply=False)` is a dry run that reports what would happen per row; `apply=True` does it.
Brands are matched by name (case-insensitive). The CSV's `gs1_digital_link` column is ignored on purpose:
the Digital Link is generated from the brand's own resolver domain (see service.digital_link).
Each product gets a language-neutral gs1:pip link from `pip_url`.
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


def gtin14(raw: str) -> str | None:
    digits = re.sub(r'\s', '', raw or '')
    if not digits.isdigit() or len(digits) not in (8, 12, 13, 14):
        return None
    return digits.zfill(14)


def check_digit_ok(g14: str) -> bool:
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(g14[:-1]))
    return (10 - total % 10) % 10 == int(g14[-1])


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

    for n, row in enumerate(rows, start=2):  # row 1 is the header
        problems = []
        g = gtin14(row.get('gtin'))
        brand_name = row.get('brand', '').strip()
        if not g:
            problems.append('GTIN must be 8, 12, 13 or 14 digits')
        elif g in seen:
            problems.append('duplicate GTIN in this file')
        elif g not in skus and store.gtin_taken(g):
            problems.append('this GTIN is already managed by another tenant')
        if g:
            seen.add(g)
        if not row.get('title'):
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
        if existing and brand and existing['parent_id'] != brand['id']:
            problems.append('this GTIN already belongs to a different brand')
        image_name = os.path.basename(row.get('image_url', '')).lower()
        has_image = image_name in images
        notes = []
        if image_name and images and not has_image:
            notes.append(f'image {image_name} is not in the ZIP')
        elif image_name and not images:
            notes.append('no images ZIP supplied')
        if g and not check_digit_ok(g):
            notes.append('GTIN check digit does not match')  # warning only; TODO (coming): strict validation
        brand_rows.setdefault(brand_name.lower(), {'name': brand_name, 'exists': bool(brand), 'rows': 0})['rows'] += 1
        report.append({'row': n, 'gtin': g, 'sku': row.get('sku'), 'title': row.get('title'), 'brand': brand_name,
                       'action': 'error' if problems else ('update' if existing else 'create'),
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
    for row, rep in zip(rows, report):
        if rep['action'] == 'error':
            continue
        key = row['brand'].strip().lower()
        brand = brands.get(key)
        if brand is None:
            brand = store.create_scope(tenant_id, 'brand', root['id'], None, row['brand'].strip(),
                                       settings={'domain': domains[key]} if domains.get(key) else None)
            brands[key] = brand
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
