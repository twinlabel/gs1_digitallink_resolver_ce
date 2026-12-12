import React from 'react';

const TAG = { tenant: 'Corp', brand: 'Brand', sku: 'SKU', qualifier: 'Qual' };

export default function Tree({ node, selected, onSelect }) {
  if (!node) return null;
  const label = node.kind === 'sku' ? `${node.name} · ${node.key}` : node.kind === 'qualifier' ? `${node.name} (${node.key})` : node.name;
  return (
    <div className="tree">
      <ul>
        <Item node={node} label={label} selected={selected} onSelect={onSelect} />
      </ul>
    </div>
  );
}

function Item({ node, label, selected, onSelect }) {
  return (
    <li>
      <button className={`item ${selected === node.id ? 'sel' : ''}`} onClick={() => onSelect(node.id)}>
        <span className="tag">{TAG[node.kind]}</span>{label}
      </button>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((c) => (
            <Item key={c.id} node={c}
              label={c.kind === 'sku' ? `${c.name} · ${c.key}` : c.kind === 'qualifier' ? `${c.name} (${c.key})` : c.name}
              selected={selected} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}
