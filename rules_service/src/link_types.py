"""The GS1 link types the layer offers. Pickers use this list, so a link type can never be mistyped.

Source of truth is the GS1 Web Vocabulary (https://ref.gs1.org/voc/); this is the subset brand managers work with.
`template` marks the types that have a ready-made page template in templates.py.
TODO (coming): load the full vocabulary and let a corporation limit the list per tenant.
"""
from __future__ import annotations

LINK_TYPES = [
    {'linktype': 'gs1:pip', 'label': 'Product page', 'blurb': 'The consumer page about this exact product. What a normal scan opens.'},
    {'linktype': 'gs1:recipeInfo', 'label': 'Recipes', 'blurb': 'Ideas for cooking or serving the product.'},
    {'linktype': 'gs1:certificationInfo', 'label': 'Certificates', 'blurb': 'Organic, fair-trade, quality or compliance certificates.'},
    {'linktype': 'gs1:sustainabilityInfo', 'label': 'Sustainability & recycling', 'blurb': 'Environmental claims, recycling instructions, carbon footprint.'},
    {'linktype': 'gs1:packagingInfo', 'label': 'Packaging', 'blurb': 'What the packaging is made of and how to dispose of each part.'},
    {'linktype': 'gs1:ingredientsInfo', 'label': 'Ingredients', 'blurb': 'What the product contains.'},
    {'linktype': 'gs1:nutritionalInfo', 'label': 'Nutrition', 'blurb': 'Nutrition facts per serving or per 100 g.'},
    {'linktype': 'gs1:allergenInfo', 'label': 'Allergens', 'blurb': 'Allergens the product contains or may contain.'},
    {'linktype': 'gs1:safetyInfo', 'label': 'Safety', 'blurb': 'Safety, warnings and handling information.'},
    {'linktype': 'gs1:promotion', 'label': 'Promotion', 'blurb': 'A current offer, campaign or competition.'},
    {'linktype': 'gs1:instructions', 'label': 'Instructions', 'blurb': 'How to use, assemble or care for the product.'},
    {'linktype': 'gs1:support', 'label': 'Support & contact', 'blurb': 'Help, warranty and a way to reach the brand.'},
    {'linktype': 'gs1:registerProduct', 'label': 'Register the product', 'blurb': 'Warranty or loyalty registration.'},
]
LINKTYPE_IDS = {t['linktype'] for t in LINK_TYPES}


def catalogue() -> list[dict]:
    import templates
    return [{**t, 'template': t['linktype'] in templates.TEMPLATES} for t in LINK_TYPES]
