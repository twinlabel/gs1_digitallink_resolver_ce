import React, { useEffect, useState } from 'react';
import { api } from './api.js';

// Validation + publish + drift. TODO (coming): approval workflow, audit log and rollback.
export default function Publish({ tid, view, canEdit }) {
  const [status, setStatus] = useState([]);
  const [outcome, setOutcome] = useState(null);
  const sid = view.scope.id;

  const refresh = () => api.status(tid, sid).then(setStatus).catch(() => setStatus([]));
  useEffect(() => { setOutcome(null); refresh(); }, [tid, sid]); // eslint-disable-line

  const publish = async (force) => {
    const r = await api.publish(tid, sid, force);
    setOutcome(r.data);
    refresh();
  };
  const drifted = status.some((s) => s.state === 'drifted');

  return (
    <div>
      <h3>Checks for this level</h3>
      {view.issues.length === 0 && <div className="result">No problems found.</div>}
      {view.issues.map((i, n) => <div key={n} className={`issue ${i.severity}`}>{i.message}</div>)}
      {view.documentIssues.filter((i) => i.scope_id !== sid && i.severity === 'error').map((i, n) => (
        <div key={'d' + n} className="issue">Elsewhere on this product: {i.message}</div>
      ))}
      <h3>Resolver state</h3>
      {status.map((s) => (
        <div className="card" key={s.sku_id}>
          {s.name} <span className={`pill ${s.state}`}>{s.state}</span>
          {s.changes.map((c, n) => (
            <div key={n} className="from">
              {c.kind === 'edited-outside-layer' ? 'Edited in the resolver' : 'Missing in the resolver'}:
              {' '}{c.link.title} → {c.link.href}
            </div>
          ))}
        </div>
      ))}
      {canEdit && <button className="primary" onClick={() => publish(false)}>Publish to resolver</button>}
      {canEdit && drifted && <button className="link" onClick={() => publish(true)}>Overwrite outside edits</button>}
      {outcome && outcome.results.map((r, n) => (
        <div key={n} className={r.result === 'published' || r.result === 'unchanged' ? 'result' : 'issue'}>
          {r.anchor}: {r.result}
          {(r.issues || []).filter((i) => i.severity === 'error').map((i, k) => <div key={k}>{i.message}</div>)}
          {r.message && <div>{r.message}</div>}
        </div>
      ))}
    </div>
  );
}
