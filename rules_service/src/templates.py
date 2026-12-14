"""Ready-made page templates for GS1 link types, for products whose own website lacks the information.

A template is a list of fields; `render` turns saved content into a small, script-free mobile page that the
rules-service serves publicly at /p/<scope>/<type>[/<language>]. All text is HTML-escaped and URLs must be http(s).
"""
from __future__ import annotations

import html
import re

TEXT, AREA, LIST, STEPS, URL = 'text', 'textarea', 'list', 'steps', 'url'
LIMITS = {TEXT: 300, AREA: 5000, LIST: 300, STEPS: 600, URL: 500}
MAX_LINES = 40


def f(key, label, kind=TEXT, placeholder='', required=False, hint=''):
    return {'key': key, 'label': label, 'kind': kind, 'placeholder': placeholder, 'required': required, 'hint': hint}


TEMPLATES = {
    'gs1:pip': {
        'label': 'Product page', 'intro': 'A simple consumer page about the product.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Crisp apple juice', True),
            f('description', 'Description', AREA, 'What makes this product special'),
            f('highlights', 'Highlights (one per line)', LIST, '100% pressed apples\nNo added sugar'),
            f('buy_url', 'Where to buy (URL)', URL, 'https://…'),
        ]},
    'gs1:recipeInfo': {
        'label': 'Recipe', 'intro': 'One recipe that uses the product.',
        'fields': [
            f('headline', 'Recipe name', TEXT, 'Apple oat bake', True),
            f('time', 'Time and servings', TEXT, '30 min · serves 4'),
            f('ingredients', 'Ingredients (one per line)', LIST, '200 g oats\n2 apples', ),
            f('steps', 'Steps (one per line)', STEPS, 'Heat the oven to 180 °C.\nMix everything.'),
        ]},
    'gs1:certificationInfo': {
        'label': 'Certificates', 'intro': 'Certificates and standards the product meets.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Certified organic', True),
            f('certificates', 'Certificates (one per line)', LIST, 'EU Organic · SE-EKO-01\nFairtrade'),
            f('issuer', 'Issued by', TEXT, 'Control body or standard owner'),
            f('valid_until', 'Valid until', TEXT, '2027-06-30'),
            f('certificate_url', 'Link to the certificate (URL)', URL, 'https://…'),
        ]},
    'gs1:sustainabilityInfo': {
        'label': 'Sustainability', 'intro': 'Environmental information for consumers.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Good for people and planet', True),
            f('summary', 'Summary', AREA, 'What the brand is doing'),
            f('claims', 'Facts and claims (one per line)', LIST, 'Carbon footprint 0.4 kg CO2e\n100% renewable energy'),
            f('report_url', 'Full report (URL)', URL, 'https://…'),
        ]},
    'gs1:packagingInfo': {
        'label': 'Packaging', 'intro': 'What the packaging is made of and where it goes.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Recycle the right way', True),
            f('parts', 'Parts and disposal (one per line)', LIST, 'Bottle: glass, recycle as glass\nCap: metal, recycle as metal', ),
            f('notes', 'Notes', AREA, 'Rinse before recycling'),
        ]},
    'gs1:ingredientsInfo': {
        'label': 'Ingredients', 'intro': 'The full ingredient list.',
        'fields': [
            f('headline', 'Headline', TEXT, 'What is inside', True),
            f('ingredients', 'Ingredients (one per line, largest first)', LIST, 'Apples 100%'),
            f('notes', 'Notes', AREA, 'Origin of main ingredients'),
        ]},
    'gs1:nutritionalInfo': {
        'label': 'Nutrition', 'intro': 'Nutrition facts.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Nutrition facts', True),
            f('per', 'Values given per', TEXT, '100 ml'),
            f('facts', 'Facts (one per line, "Name: value")', LIST, 'Energy: 190 kJ\nFat: 0 g\nSugars: 10 g'),
            f('notes', 'Notes', AREA, ''),
        ]},
    'gs1:allergenInfo': {
        'label': 'Allergens', 'intro': 'Allergen information.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Allergen information', True),
            f('contains', 'Contains (one per line)', LIST, 'Milk\nGluten (oats)'),
            f('may_contain', 'May contain traces of (one per line)', LIST, 'Nuts'),
            f('notes', 'Notes', AREA, ''),
        ]},
    'gs1:safetyInfo': {
        'label': 'Safety', 'intro': 'Warnings and safe handling.',
        'fields': [
            f('headline', 'Headline', TEXT, 'Safety information', True),
            f('warnings', 'Warnings (one per line)', LIST, 'Keep out of reach of children'),
            f('handling', 'Handling and storage', AREA, 'Store in a cool, dry place'),
            f('contact', 'Emergency contact', TEXT, '+46 8 123 45 67'),
        ]},
    'gs1:promotion': {
        'label': 'Promotion', 'intro': 'A current offer or campaign.',
        'fields': [
            f('headline', 'Offer', TEXT, '2 for 1 this summer', True),
            f('details', 'Details', AREA, 'How the offer works'),
            f('valid_until', 'Valid until', TEXT, '2027-08-31'),
            f('code', 'Offer code', TEXT, 'SUMMER'),
            f('cta_url', 'Claim the offer (URL)', URL, 'https://…'),
            f('terms', 'Terms', AREA, ''),
        ]},
}

CSS = """
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#0B0B2E;background:#F6F7FC}
main{max-width:34rem;margin:0 auto;padding:1.25rem 1.1rem 2.5rem}
.kicker{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:#4D4DD0;font-weight:700;margin:0 0 .35rem}
h1{font-size:1.6rem;line-height:1.2;margin:0 0 .35rem;color:#0000B5}
.by{color:#5A5F7A;margin:0 0 1rem;font-size:.9rem}
.hero{display:block;width:100%;max-height:15rem;object-fit:contain;background:#fff;border:1px solid #D5D8E6;border-radius:1rem;padding:1rem;margin:0 0 1.25rem}
section{background:#fff;border:1px solid #D5D8E6;border-radius:1rem;padding:1rem 1.1rem;margin:0 0 .8rem}
h2{font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:#5A5F7A;margin:0 0 .4rem}
p{margin:0 0 .5rem}ul,ol{margin:0;padding-left:1.2rem}li{margin:.2rem 0}
dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:.3rem 1rem}dt{color:#5A5F7A}dd{margin:0;font-weight:600;text-align:right}
a.btn{display:block;text-align:center;background:#0000B5;color:#fff;text-decoration:none;font-weight:600;padding:.8rem 1rem;border-radius:.8rem;margin:0 0 .8rem}
footer{color:#5A5F7A;font-size:.75rem;text-align:center;margin-top:1.2rem}
"""


class ContentError(ValueError):
    pass


def lines(value: str) -> list[str]:
    return [ln.strip() for ln in (value or '').splitlines() if ln.strip()]


def validate_content(linktype: str, content: dict, require: bool = True) -> dict:
    tpl = TEMPLATES.get(linktype)
    if not tpl:
        raise ContentError(f'there is no page template for {linktype}')
    if not isinstance(content, dict):
        raise ContentError('content must be an object')
    out = {}
    for fld in tpl['fields']:
        raw = content.get(fld['key'])
        value = raw.strip() if isinstance(raw, str) else ''
        if not value:
            if require and fld['required']:
                raise ContentError(f"{fld['label']} is required")
            continue
        kind = fld['kind']
        if kind in (LIST, STEPS):
            items = lines(value)
            if len(items) > MAX_LINES or any(len(i) > LIMITS[kind] for i in items):
                raise ContentError(f"{fld['label']}: at most {MAX_LINES} lines of {LIMITS[kind]} characters")
            value = '\n'.join(items)
        elif len(value) > LIMITS[kind]:
            raise ContentError(f"{fld['label']} is too long (max {LIMITS[kind]} characters)")
        if kind == URL and not re.match(r'^https?://[^\s]+$', value):
            raise ContentError(f"{fld['label']} must be an http(s) URL")
        out[fld['key']] = value
    return out


def _e(text: str) -> str:
    return html.escape(text, quote=True)


def _block(fld: dict, value: str) -> str:
    kind, label = fld['kind'], _e(fld['label'].split(' (')[0])
    if kind == URL:
        return ''
    if fld['key'] == 'headline':
        return ''
    if kind == LIST and fld['key'] == 'facts':
        rows = ''.join(f'<dt>{_e(a.strip())}</dt><dd>{_e(b.strip())}</dd>'
                       for a, _, b in (ln.partition(':') for ln in lines(value)))
        return f'<section><h2>{label}</h2><dl>{rows}</dl></section>'
    if kind == LIST:
        return f"<section><h2>{label}</h2><ul>{''.join(f'<li>{_e(i)}</li>' for i in lines(value))}</ul></section>"
    if kind == STEPS:
        return f"<section><h2>{label}</h2><ol>{''.join(f'<li>{_e(i)}</li>' for i in lines(value))}</ol></section>"
    paras = ''.join(f'<p>{_e(p)}</p>' for p in re.split(r'\n\s*\n|\n', value) if p.strip())
    return f'<section><h2>{label}</h2>{paras}</section>'


def render(linktype: str, content: dict, ctx: dict) -> str:
    """ctx: product (name), brand (name), language (BCP 47 or ''), image_url (or None)."""
    tpl = TEMPLATES[linktype]
    content = validate_content(linktype, content, require=False)
    headline = content.get('headline') or ctx.get('product') or tpl['label']
    body = ''.join(_block(fld, content[fld['key']]) for fld in tpl['fields'] if fld['key'] in content)
    buttons = ''.join(f'<a class="btn" href="{_e(content[fld["key"]])}" rel="noopener noreferrer">{_e(fld["label"].split(" (")[0])}</a>'
                      for fld in tpl['fields'] if fld['kind'] == URL and fld['key'] in content)
    img = f'<img class="hero" src="{_e(ctx["image_url"])}" alt="">' if ctx.get('image_url') else ''
    by = ' · '.join(x for x in (ctx.get('product'), ctx.get('brand')) if x)
    lang = _e(ctx.get('language') or 'en')
    return (f'<!doctype html><html lang="{lang}"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{_e(headline)}</title><style>{CSS}</style></head><body><main>{img}'
            f'<p class="kicker">{_e(tpl["label"])}</p><h1>{_e(headline)}</h1>'
            f'<p class="by">{_e(by)}</p>{body}{buttons}'
            '<footer>Made with GS1 Digital Link Resolver rules layer</footer></main></body></html>')


def public_templates() -> dict:
    return {lt: {'label': t['label'], 'intro': t['intro'], 'fields': t['fields']} for lt, t in TEMPLATES.items()}
