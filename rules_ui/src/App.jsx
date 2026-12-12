import React, { useCallback, useEffect, useState } from 'react';
import { api, getUser, setUser } from './api.js';
import Tree from './Tree.jsx';
import GraphView from './GraphView.jsx';
import Simulator from './Simulator.jsx';
import Editor from './Editor.jsx';
import Publish from './Publish.jsx';

const DEMO_USERS = ['admin@nordicfoods.example', 'anna@nordicfoods.example', 'vera@nordicfoods.example', 'admin@othercorp.example'];

export default function App() {
  const [user, setUserState] = useState(getUser());
  const [meta, setMeta] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [roles, setRoles] = useState([]);
  const [tree, setTree] = useState(null);
  const [sid, setSid] = useState(null);
  const [view, setView] = useState(null);
  const [tab, setTab] = useState('test');
  const [highlight, setHighlight] = useState([]);
  const [selectedLink, setSelectedLink] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.meta().then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    setError(''); setTree(null); setView(null); setSid(null);
    api.me().then((me) => {
      const m = me.memberships[0];
      if (!m) { setError('This user has no access to any tenant.'); return; }
      setRoles(me.memberships.map((x) => x.role));
      setTenant(m.tenant_id);
      return api.tree(m.tenant_id).then((t) => { setTree(t); setSid(t.id); });
    }).catch((e) => setError(e.message));
  }, [user]);

  const load = useCallback(() => {
    if (!tenant || !sid) return Promise.resolve();
    return api.scope(tenant, sid).then((v) => { setView(v); }).catch((e) => setError(e.message));
  }, [tenant, sid]);
  useEffect(() => { setHighlight([]); setSelectedLink(null); load(); }, [load]);

  const reloadAll = async () => {
    await load();
    if (tenant) api.tree(tenant).then(setTree).catch(() => {});
  };
  const canEdit = roles.includes('corporate_admin') || (roles.includes('brand_manager') && view?.scope.kind !== 'tenant');

  return (
    <div className="app">
      <header>
        <h1>Resolver rules · what happens when a product is scanned</h1>
        <label style={{ margin: 0, color: '#fff' }}>Signed in as&nbsp;
          <select value={user} onChange={(e) => { setUser(e.target.value); setUserState(e.target.value); }}>
            {DEMO_USERS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </label>
      </header>
      <nav>
        <h3>Products</h3>
        <Tree node={tree} selected={sid} onSelect={setSid} />
      </nav>
      <main>
        {error && <div className="issue" style={{ margin: 12 }}>{error}</div>}
        {view && (
          <>
            <div className="crumbs">{view.breadcrumb.map((b) => b.name).join(' › ')}</div>
            <GraphView graph={view.graph} highlight={highlight} selectedLink={selectedLink} onSelectLink={(id) => { setSelectedLink(id); setTab('edit'); }} />
          </>
        )}
      </main>
      <aside>
        <div className="tabs">
          {[['test', 'Test a scan'], ['edit', 'Edit'], ['publish', 'Publish']].map(([k, t]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>
          ))}
        </div>
        {view && tab === 'test' && <Simulator tid={tenant} sid={sid} meta={meta} onResult={setHighlight} />}
        {view && tab === 'edit' && <Editor tid={tenant} view={view} selectedLink={selectedLink} canEdit={canEdit} reload={reloadAll} meta={meta} />}
        {view && tab === 'publish' && <Publish tid={tenant} view={view} canEdit={canEdit} />}
      </aside>
    </div>
  );
}
