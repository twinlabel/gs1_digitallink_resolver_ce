import React, { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { originLabel } from './layout.js';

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
  const expanded = type === 'link' && (open || data.expanded);
  return (
    <div className={cls} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <Handle type="target" position={Position.Top} />
      <div className="kind">{KIND_TITLE[type]}{data.isDefault ? ' · default' : ''}</div>
      <div className="label">{data.label}</div>
      {data.sub && <div className="sub">{data.sub}</div>}
      {type === 'link' && <div className="url">{data.href}</div>}
      {origin && <div className="origin">{origin}</div>}
      <Badges badges={data.badges} />
      {expanded && <div className="popover-card"><LinkPreview preview={data.preview} /></div>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export const nodeTypes = Object.fromEntries(
  Object.keys(KIND_TITLE).map((k) => [k, (props) => <RuleNode type={k} {...props} />]),
);
