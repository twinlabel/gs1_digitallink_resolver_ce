import { Approved, Appstore, Catalogue, Checks, Clipboard, Dashboard, Fallback, IdCard, LinkTypes, Members, Rocket, Settings, Slideshow, Smartphone, Translation, UploadFile, World } from '@/components/icons.jsx';

// `live` pages are built; the rest render a placeholder that says what is planned.
// Every planned item carries the brief's "TODO (coming)" so it is easy to grep for.
export const NAV = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', title: 'Overview', icon: Dashboard, live: true, kbd: 'G O' },
      { id: 'get-started', title: 'Get started', icon: Clipboard, live: true },
      { id: 'studio', title: 'Rule graph', icon: Slideshow, live: true, kbd: 'G R' },
      { id: 'simulator', title: 'Scan simulator', icon: Smartphone, live: true, kbd: 'G S' },
      { id: 'livemap', title: 'Live scan map', icon: World, live: true, kbd: 'G M' },
      { id: 'qrcodes', title: 'QR codes', icon: Appstore, live: true, kbd: 'G Q' },
      { id: 'publishing', title: 'Publishing', icon: Rocket, live: true, kbd: 'G P' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { id: 'products', title: 'Brands & products', icon: Catalogue, live: true, kbd: 'G B' },
      { id: 'checks', title: 'Checks', icon: Checks, live: true, kbd: 'G C' },
    ],
  },
  {
    label: 'Rule library',
    items: [
      {
        id: 'linktypes', title: 'Default link types', icon: LinkTypes,
        blurb: 'Set the default link type once per corporation, brand or product and let everything below inherit it.',
        planned: ['Corporate default link type with per-brand overrides', 'Pick from the GS1 Web Vocabulary link types', 'See every product that inherits or overrides a default'],
      },
      {
        id: 'languages', title: 'Languages & markets', icon: Translation,
        blurb: 'One place to manage the languages (BCP 47) and countries (ISO 3166-1 alpha-2) your links can serve.',
        planned: ['Allowed language and market lists per brand', 'Fallback language per brand', 'Coverage matrix: which products lack a language or market'],
      },
      {
        id: 'fallbacks', title: 'Final fallbacks', icon: Fallback,
        blurb: 'Decide what is served when nothing matches, per corporation, brand or product.',
        planned: ['Fallback link library with inheritance', 'Find products that would end on a choice list', 'One-click fix for the "no fallback" check'],
      },
    ],
  },
  {
    label: 'Governance',
    items: [
      {
        id: 'members', title: 'Members & roles', icon: Members,
        blurb: 'Manage who is corporate admin, brand manager or viewer, per tenant and per brand.',
        planned: ['Invite and remove members', 'Role per tenant and per brand', 'Tenant isolation report'],
      },
      {
        id: 'approvals', title: 'Approvals', icon: Approved,
        blurb: 'A draft and publish workflow so changes are reviewed before they reach the resolver.',
        planned: ['Draft changes with a visual diff of the graph', 'Reviewer assignment per brand', 'Publish on approval'],
      },
      {
        id: 'audit', title: 'Audit log & rollback', icon: Clipboard,
        blurb: 'Every change and publication recorded, with the option to roll back to an earlier version.',
        planned: ['Who changed what and when', 'Compare two publications', 'Roll back a product to a previous publication'],
      },
    ],
  },
  {
    label: 'Admin',
    items: [
      {
        id: 'import', title: 'Bulk import', icon: UploadFile, live: true, kbd: 'G I',
      },
      {
        id: 'standards', title: 'Standards checks', icon: IdCard,
        blurb: 'Validation against the GS1 Digital Link standard beyond the publish checks.',
        planned: ['GTIN check-digit validation', 'Qualifier syntax and order checks', 'Conformance report against the GS1-Conformant Resolver standard'],
      },
      {
        id: 'sso', title: 'Authentication & SSO', icon: Settings,
        blurb: 'Sign in with your corporate identity provider instead of the demo user switcher.',
        planned: ['OIDC / SAML single sign-on', 'Session management', 'Service accounts for the publisher'],
      },
    ],
  },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));
export const byId = (id) => ALL_ITEMS.find((i) => i.id === id);
