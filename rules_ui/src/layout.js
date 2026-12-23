import dagre from '@dagrejs/dagre';

export const SIZES = {
  scope: [200, 96], request: [208, 104], linktype: [196, 132], language: [172, 106], market: [172, 106],
  fallback: [192, 104], link: [224, 144], outcome: [184, 92],
};

// Reserve a column for each decision and room between branches for validation badges.
export function layout(graph) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 32, ranksep: 90 });
  g.setDefaultEdgeLabel(() => ({}));
  graph.nodes.forEach((n) => {
    const [w, h] = SIZES[n.type] || [200, 60];
    g.setNode(n.id, { width: w, height: h });
  });
  graph.edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  const nodes = graph.nodes.map((n) => {
    const p = g.node(n.id);
    const [w, h] = SIZES[n.type] || [200, 60];
    return { ...n, style: { width: w }, position: { x: p.x - w / 2, y: p.y - h / 2 } };
  });
  return { nodes, edges: graph.edges };
}

// Where a value comes from, as a short label ("from Fjord Juice") or null when it is the scope's own.
export function originLabel(data) {
  return data.inherited && data.origin ? `from ${data.origin}` : null;
}
