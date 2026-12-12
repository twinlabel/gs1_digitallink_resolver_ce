// Derived numbers shared by the sidebar badges and the dashboard pages.
export function computeStats(ws) {
  const { scopes, views, status } = ws;
  const skus = scopes.filter((s) => s.kind === 'sku');
  const issues = [];
  for (const s of scopes) {
    for (const i of views[s.id]?.issues || []) issues.push({ ...i, scope: s });
  }
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity !== 'error');
  const count = (state) => status.filter((s) => s.state === state).length;
  const linkCount = scopes.reduce((n, s) => n + (views[s.id]?.effective.links.filter((l) => !l.inherited).length || 0), 0);
  const published = count('in-sync') + count('pending') + count('drifted');
  return {
    brands: scopes.filter((s) => s.kind === 'brand').length,
    skus: skus.length,
    qualifiers: scopes.filter((s) => s.kind === 'qualifier').length,
    links: linkCount,
    issues, errors, warnings,
    inSync: count('in-sync'), pending: count('pending'), drifted: count('drifted'),
    unpublished: count('unpublished') + count('missing'),
    published,
    coverage: skus.length ? Math.round((count('in-sync') / skus.length) * 100) : 0,
  };
}

export const STATE_META = {
  'in-sync': { label: 'In sync', tone: 'success' },
  pending: { label: 'Changes to publish', tone: 'warning' },
  drifted: { label: 'Edited in resolver', tone: 'danger' },
  missing: { label: 'Missing in resolver', tone: 'danger' },
  unpublished: { label: 'Not published', tone: 'muted' },
  unknown: { label: 'Unknown', tone: 'muted' },
};

export const TONE_CLASS = {
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-destructive/10 text-destructive',
  muted: 'bg-muted text-muted-foreground',
  info: 'bg-accent text-accent-foreground',
};
