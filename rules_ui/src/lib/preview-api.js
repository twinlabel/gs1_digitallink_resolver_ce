// Static preview backend (GitHub Pages): reads a seeded snapshot and runs the real rules engine
// (engine.py / graph.py / service.py) in the browser with Pyodide (self-hosted, no CDN). Read-only: no database, no resolver.
const BASE = import.meta.env.BASE_URL;
const PYODIDE = new URL(BASE + 'preview/pyodide/', document.baseURI).href; // bundled by `npm run preview:assets`

const HELPER = `
import json, service
def run(op, scopes_json, sid, req_json):
    by_id = service.index(json.loads(scopes_json))
    req = json.loads(req_json)
    if op == 'scope':
        out = service.scope_view(by_id, sid)
    else:
        out = service.simulate_scope(by_id, sid, req)
    return json.dumps(out, default=str)
`;

let ready;
function boot() {
  ready ||= (async () => {
    const [{ loadPyodide }, snapshot] = await Promise.all([
      import(/* @vite-ignore */ PYODIDE + 'pyodide.mjs'),
      fetch(BASE + 'preview/snapshot.json').then((r) => r.json()),
    ]);
    const py = await loadPyodide({ indexURL: PYODIDE });
    for (const f of ['engine', 'graph', 'service']) {
      py.FS.writeFile(`/home/pyodide/${f}.py`, await fetch(`${BASE}preview/py/${f}.py`).then((r) => r.text()));
    }
    py.runPython(HELPER);
    return { py, snapshot, run: py.globals.get('run') };
  })();
  return ready;
}

const fail = (status, message) => Object.assign(new Error(message), { status });

export async function previewCall(method, path, body, user) {
  const { snapshot, run } = await boot();
  if (path === '/meta') return { status: 200, data: snapshot.meta };
  if (path === '/me') return { status: 200, data: { user, memberships: snapshot.memberships[user] || [] } };

  const m = path.match(/^\/tenants\/([^/]+)\/(tree|scopes\/([^/?]+)(?:\/(simulate|status))?)/);
  if (!m) throw fail(404, 'not found');
  const [, tid, what, sid, action] = m;
  const scopes = snapshot.scopes[tid];
  if (!scopes || !(snapshot.memberships[user] || []).some((x) => x.tenant_id === tid)) throw fail(404, 'not found');

  if (method !== 'GET' && action !== 'simulate') {
    throw fail(403, 'This hosted preview is read-only. Run the full stack to edit and publish.');
  }
  if (what === 'tree') {
    const nodes = new Map(scopes.map((s) => [s.id, { id: s.id, kind: s.kind, key: s.key, name: s.name, parent_id: s.parent_id, children: [] }]));
    let root = null;
    for (const n of nodes.values()) (nodes.get(n.parent_id)?.children.push(n)) || (root = n);
    return { status: 200, data: root };
  }
  if (action === 'status') {
    const data = scopes.filter((s) => s.kind === 'sku').map((s) => ({
      sku_id: s.id, name: s.name, state: 'unpublished', anchor: '/01/' + s.key, changes: [],
    }));
    return { status: 200, data };
  }
  if (!scopes.some((s) => s.id === sid)) throw fail(404, 'not found');
  const out = run(action === 'simulate' ? 'simulate' : 'scope', JSON.stringify(scopes), sid, JSON.stringify(body || {}));
  return { status: 200, data: JSON.parse(out) };
}
