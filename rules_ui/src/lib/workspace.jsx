import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getUser, setUser as persistUser } from '@/api.js';

const Ctx = createContext(null);
export const useWorkspace = () => useContext(Ctx);

export const DEMO_USERS = [
  { email: 'admin@nordicfoods.example', name: 'Nora Admin', role: 'Corporate admin' },
  { email: 'anna@nordicfoods.example', name: 'Anna Brand', role: 'Brand manager' },
  { email: 'vera@nordicfoods.example', name: 'Vera Viewer', role: 'Viewer' },
  { email: 'admin@othercorp.example', name: 'Otto Other', role: 'Other tenant' },
  { email: 'admin@retail.example', name: 'Rita Retail', role: 'Retail Test Group (import demo)' },
];

function flatten(node, out = []) {
  if (!node) return out;
  out.push(node);
  node.children.forEach((c) => flatten(c, out));
  return out;
}

// One place that loads the tenant tree, every scope's checks and the resolver status, so the
// overview, products, checks and publishing pages stay consistent and update together.
export function WorkspaceProvider({ children }) {
  const [user, setUserState] = useState(getUser());
  const [meta, setMeta] = useState(null);
  const [me, setMe] = useState(null);
  const [tree, setTree] = useState(null);
  const [views, setViews] = useState({});
  const [status, setStatus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  const membership = me?.memberships?.[0] || null;
  const tid = membership?.tenant_id || null;
  const roles = useMemo(() => (me?.memberships || []).map((m) => m.role), [me]);

  useEffect(() => { api.meta().then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    (async () => {
      try {
        const who = await api.me();
        if (!live) return;
        setMe(who);
        const m = who.memberships[0];
        if (!m) { setTree(null); setViews({}); setStatus([]); setError('This user has no access to any tenant.'); return; }
        const t = await api.tree(m.tenant_id);
        const all = flatten(t);
        const [vs, st] = await Promise.all([
          Promise.all(all.map((s) => api.scope(m.tenant_id, s.id).then((v) => [s.id, v]))),
          api.status(m.tenant_id, t.id).catch(() => []),
        ]);
        if (!live) return;
        setTree(t); setViews(Object.fromEntries(vs)); setStatus(st);
      } catch (e) {
        if (live) setError(e.message);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [user, tick]);

  const scopes = useMemo(() => flatten(tree), [tree]);
  const scopeById = useMemo(() => Object.fromEntries(scopes.map((s) => [s.id, s])), [scopes]);
  const statusBySku = useMemo(() => Object.fromEntries(status.map((s) => [s.sku_id, s])), [status]);

  const setUser = useCallback((email) => { persistUser(email); setUserState(email); }, []);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const canEdit = useCallback(
    (kind) => roles.includes('corporate_admin') || (roles.includes('brand_manager') && kind !== 'tenant'),
    [roles],
  );

  const value = {
    user, setUser, me, membership, tid, roles, meta, tree, scopes, scopeById, views, status, statusBySku,
    loading, error, refresh, canEdit,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
