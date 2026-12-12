import React, { useState } from 'react';
import { api } from './api.js';

// "Test a scan": the answer comes from the same matching logic as the resolver (checked by the
// conformance test) and the winning path is lit up in the graph.
export default function Simulator({ tid, sid, meta, onResult }) {
  const [form, setForm] = useState({ linktype: '', languages: 'sv-SE,sv', market: 'SE' });
  const [result, setResult] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const run = async () => {
    const r = await api.simulate(tid, sid, {
      linktype: form.linktype || null, languages: form.languages, market: form.market.toUpperCase() || null,
    });
    setResult(r);
    onResult(r.highlight || []);
  };

  return (
    <div>
      <h3>Test a scan</h3>
      <label>Link type asked for (empty = none)</label>
      <input value={form.linktype} onChange={set('linktype')} placeholder="gs1:pip" />
      <label>Language of the phone (comma separated, in order of preference)</label>
      <input value={form.languages} onChange={set('languages')} list="langs" />
      <datalist id="langs">{Object.keys(meta?.languages || {}).map((l) => <option key={l} value={l} />)}</datalist>
      <label>Market (country code the scan comes from)</label>
      <input value={form.market} onChange={set('market')} maxLength={2} placeholder="SE" />
      <button className="primary" onClick={run}>Test scan</button>
      <p className="note">The market travels as ?context=XX: Resolver CE v3 has no country detection of its own.</p>
      {result && (
        <>
          {result.steps.map((s, i) => (
            <div className="step" key={i}><b>{i + 1}. {s.title}</b>{s.text}</div>
          ))}
          <div className="result">
            <b>{result.status}</b> {result.location ? <>→ {result.location}</> : result.kind}
          </div>
        </>
      )}
    </div>
  );
}
