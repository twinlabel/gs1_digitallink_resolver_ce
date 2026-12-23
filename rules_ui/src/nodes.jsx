import React, { createContext, useContext, useEffect, useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { originLabel } from './layout.js';

// Provided by GraphView. `links` maps a link ref to its node data so a language/market node can rewrite its links.
export const EditContext = createContext({ canEdit: false });

const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const problemOf = (f) => {
  if (!f.title.trim()) return 'Give the link a title';
  if (!/^https?:\/\//.test(f.href)) return 'The URL must start with http:// or https://';
  if (f.language && !LANG_RE.test(f.language)) return "Language must be a tag such as 'sv'";
  if (f.market && !/^[A-Za-z]{2}$/.test(f.market)) return 'Market must be 2 letters such as SE';
  return null;
};
const asLink = (d, over = {}) => ({
  linktype: d.linktype, href: d.href, title: d.title, type: d.mediaType,
  language: d.language || null, market: d.market || null, ...over,
});

// Runs the same publish checks as the server on the would-be result, so badges update while typing.
function useDryRun(ctx, ops, active) {
  const [res, setRes] = useState(null);
  const key = JSON.stringify(ops);
  useEffect(() => {
    if (!active || !ops) { setRes(null); return undefined; }
    const t = setTimeout(() => ctx.api.editLinks(ctx.tid, ctx.sid, ops, true).then(setRes).catch((e) => setRes({ error: e.message })), 300);
    return () => clearTimeout(t);
  }, [key, active]); // eslint-disable-line react-hooks/exhaustive-deps
  return res;
}

function Result({ res }) {
  if (!res) return null;
  if (res.error) return <div className="edit-msg bad">{res.error}</div>;
  if (!res.issues.length) return <div className="edit-msg ok">No problems found</div>;
  return <>{res.issues.map((i) => <div key={i.message || i.text} className="edit-msg bad">{i.message || i.text}</div>)}</>;
}

function Editor({ data, onClose }) {
  const ctx = useContext(EditContext);
  const inherited = !!data.inherited;
  const [f, setF] = useState({ title: data.title, href: data.href, language: data.language || '', market: data.market || '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const bad = problemOf(f);
  const op = { op: 'put', ...(inherited ? {} : { id: data.ref }),
    link: asLink(data, { title: f.title, href: f.href, language: f.language || null, market: f.market ? f.market.toUpperCase() : null }) };
  const res = useDryRun(ctx, [op], !bad);
  const run = async (ops) => {
    setBusy(true); setErr(null);
    try { await ctx.api.editLinks(ctx.tid, ctx.sid, ops); await ctx.reload(); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="popover-card edit-card nodrag nopan nowheel" onClick={(e) => e.stopPropagation()}>
      {inherited && <div className="edit-msg">This link is inherited. Saving creates an override at this level.</div>}
      <label>Title<input value={f.title} onChange={set('title')} /></label>
      <label>URL<input value={f.href} onChange={set('href')} /></label>
      <div className="edit-row">
        <label>Language<input value={f.language} placeholder="any" onChange={set('language')} /></label>
        <label>Market<input value={f.market} placeholder="any" maxLength={2} onChange={set('market')} /></label>
      </div>
      {bad ? <div className="edit-msg bad">{bad}</div> : <Result res={res} />}
      {err && <div className="edit-msg bad">{err}</div>}
      <div className="edit-row">
        <button disabled={!!bad || busy} onClick={() => run([op])}>{inherited ? 'Save override' : 'Save'}</button>
        {!inherited && <button className="danger" disabled={busy} onClick={() => run([{ op: 'delete', id: data.ref }])}>Delete</button>}
        <button onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// Language and market nodes rewrite the code on every link of this level beneath them.
function CodeEditor({ type, data, onClose }) {
  const ctx = useContext(EditContext);
  const field = type === 'language' ? 'language' : 'market';
  const [v, setV] = useState(data.code && data.code !== 'any' ? data.code : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const bad = v && (field === 'language' ? !LANG_RE.test(v) : !/^[A-Za-z]{2}$/.test(v))
    ? (field === 'language' ? "Use a tag such as 'sv'" : 'Use 2 letters such as SE') : null;
  const ops = (data.refs || []).map((ref) => ({
    op: 'put', id: ref, link: asLink(ctx.links[ref], { [field]: v ? (field === 'market' ? v.toUpperCase() : v) : null }),
  }));
  const res = useDryRun(ctx, ops, !bad && ops.length > 0);
  const save = async () => {
    setBusy(true); setErr(null);
    try { await ctx.api.editLinks(ctx.tid, ctx.sid, ops); await ctx.reload(); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="popover-card edit-card nodrag nopan nowheel" onClick={(e) => e.stopPropagation()}>
      <label>{type === 'language' ? 'Language' : 'Market'} for {ops.length} link(s)
        <input value={v} placeholder="any" maxLength={field === 'market' ? 2 : undefined} onChange={(e) => setV(e.target.value)} /></label>
      {bad ? <div className="edit-msg bad">{bad}</div> : <Result res={res} />}
      {err && <div className="edit-msg bad">{err}</div>}
      <div className="edit-row">
        <button disabled={!!bad || busy} onClick={save}>Save</button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

const KIND_TITLE = {
  scope: 'Scope', request: 'Request', linktype: 'Link type', language: 'Language', market: 'Market',
  fallback: 'Fallback', link: 'Link', outcome: 'Outcome',
};

function Badges({ badges }) {
  if (!badges || !badges.length) return null;
  return (
    <div className="badges">
      {badges.map((b) => (
        <span key={b.text} className={`badge-pill ${b.severity}`} title={b.text}>{b.text}</span>
      ))}
    </div>
  );
}

// EXTENSION POINT (richer previews): today a preview is title + URL. To add images, descriptions or
// an embedded page, extend `data.preview` in rules_service/src/graph.py and render it here.
export function LinkPreview({ preview }) {
  return (
    <div className="preview">
      <strong>{preview.title}</strong>
      <a href={preview.url} target="_blank" rel="noreferrer">{preview.url}</a>
    </div>
  );
}

export function RuleNode({ type, data, selected }) {
  const [open, setOpen] = useState(false);
  const origin = originLabel(data);
  const cls = ['rnode', type, data.inherited ? 'inherited' : 'own', data.highlight ? 'on' : '',
    data.dim ? 'dim' : '', selected ? 'selected' : ''].join(' ');
  const ctx = useContext(EditContext);
  const [editing, setEditing] = useState(false);
  const expanded = type === 'link' && (open || data.expanded) && !editing;
  const ownRefs = (data.refs || []).length > 0;
  const canMakeDefault = type === 'linktype' && ctx.canEdit && !data.isDefault && data.linktype && !data.inherited;
  const canEditNode = ctx.canEdit && (type === 'link' || ((type === 'language' || type === 'market') && ownRefs));
  return (
    <div className={cls} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      {type !== 'scope' && <Handle type="target" position={Position.Left} />}
      <div className="kind">{KIND_TITLE[type]}{data.isDefault ? ' · default' : ''}</div>
      <div className="label">{data.label}</div>
      {data.sub && <div className="sub">{data.sub}</div>}
      {type === 'link' && <div className="url">{data.href}</div>}
      {origin && <div className="origin">{origin}</div>}
      <Badges badges={data.badges} />
      {canEditNode && !editing && <button className="edit-btn nodrag nopan" onClick={(e) => { e.stopPropagation(); setEditing(true); }}>Edit</button>}
      {canMakeDefault && (
        <button className="edit-btn nodrag nopan" onClick={async (e) => {
          e.stopPropagation();
          await ctx.api.setRules(ctx.tid, ctx.sid, { ...ctx.ownRules, defaultLinktype: data.linktype }); ctx.reload();
        }}>Make default</button>
      )}
      {editing && type === 'link' && <Editor data={data} onClose={() => setEditing(false)} />}
      {editing && type !== 'link' && <CodeEditor type={type} data={data} onClose={() => setEditing(false)} />}
      {expanded && <div className="popover-card"><LinkPreview preview={data.preview} /></div>}
      {type !== 'outcome' && <Handle type="source" position={Position.Right} />}
    </div>
  );
}

export const nodeTypes = Object.fromEntries(
  Object.keys(KIND_TITLE).map((k) => [k, (props) => <RuleNode type={k} {...props} />]),
);
