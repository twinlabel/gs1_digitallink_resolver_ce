// What a product page needs to be "complete", and how the completeness score is computed.
// TODO (coming): load this catalogue per tenant from the rules-service so a corporation can add or reweight types.

// GS1 Web Vocabulary link types (https://ref.gs1.org/voc/?show=linktypes). `weight` counts toward the score;
// types without a weight are offered as ideas but do not change the score.
export const LINK_TYPES = [
  { key: 'pip', linktype: 'gs1:pip', label: 'Product page', weight: 40, essential: true, icon: 'ShoppingBag',
    blurb: 'The consumer page about this exact product. It is what a normal phone scan opens.',
    example: 'https://example.com/products/your-product' },
  { key: 'recipe', linktype: 'gs1:recipeInfo', label: 'Recipes', weight: 10, icon: 'Cake',
    blurb: 'Ideas for cooking or serving the product.' },
  { key: 'sustainability', linktype: 'gs1:sustainabilityInfo', label: 'Sustainability & recycling', weight: 10, icon: 'Leaf',
    blurb: 'Environmental claims, recycling instructions, carbon footprint.' },
  { key: 'certification', linktype: 'gs1:certificationInfo', label: 'Certificates', weight: 10, icon: 'Certificate',
    blurb: 'Organic, fair-trade, quality or compliance certificates.' },
  { key: 'packaging', linktype: 'gs1:packagingInfo', label: 'Packaging', weight: 10, icon: 'Box',
    blurb: 'What the packaging is made of and how to dispose of each part.' },
  { key: 'safety', linktype: 'gs1:safetyInfo', label: 'Safety & allergens', weight: 10, icon: 'ShieldCheck',
    blurb: 'Allergen, safety and handling information.' },
  { key: 'instructions', linktype: 'gs1:instructions', label: 'Instructions', icon: 'Book',
    blurb: 'How to use, assemble or care for the product.' },
  { key: 'support', linktype: 'gs1:support', label: 'Support & contact', icon: 'Message',
    blurb: 'Help, warranty and a way to reach the brand.' },
  { key: 'register', linktype: 'gs1:registerProduct', label: 'Register the product', icon: 'Clipboard',
    blurb: 'Warranty or loyalty registration.' },
];

export const ESSENTIAL = LINK_TYPES.find((t) => t.essential);
export const OPTIONAL = LINK_TYPES.filter((t) => !t.essential);
export const typeOf = (linktype) => LINK_TYPES.find((t) => t.linktype === linktype);

export const LANGUAGE_WEIGHT = 10;

// Score a SKU view (as returned by the rules-service). Inherited links count, labelled with where they come from,
// because a visitor is served them either way.
export function completeness(view) {
  const links = view?.effective?.links || [];
  const items = LINK_TYPES.filter((t) => t.weight).map((t) => {
    const found = links.filter((l) => l.linktype === t.linktype);
    const own = found.some((l) => !l.inherited);
    return { key: t.key, label: t.label, weight: t.weight, done: found.length > 0,
             origin: found.length && !own ? found[0].origin_name : null, essential: !!t.essential };
  });
  const pip = links.filter((l) => l.linktype === ESSENTIAL.linktype);
  const languages = new Set(pip.map((l) => l.language).filter((l) => l && l !== 'und'));
  items.splice(1, 0, {
    key: 'languages', label: 'Product page in 2+ languages', weight: LANGUAGE_WEIGHT, done: languages.size >= 2,
    origin: null, essential: false,
  });
  const score = items.reduce((n, i) => n + (i.done ? i.weight : 0), 0);
  return { score, items, next: items.find((i) => !i.done) || null, empty: links.length === 0 };
}

export const scoreTone = (score) => (score >= 80 ? 'success' : score >= 40 ? 'warning' : 'danger');
