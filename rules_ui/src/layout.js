import dagre from '@dagrejs/dagre';

export const SIZES = {
  scope: [220, 64], request: [250, 78], linktype: [200, 64], language: [190, 56], market: [200, 56],
  fallback: [200, 64], link: [250, 76], outcome: [200, 60],
};

// Top-to-bottom auto layout. Returns React Flow nodes/edges with positions.
export function layout(graph) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 20, ranksep: 46 });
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
    return { ...n, position: { x: p.x - w / 2, y: p.y - h / 2 } };
  });
  return { nodes, edges: graph.edges };
}

// Where a value comes from, as a short label ("from Fjord Juice") or null when it is the scope's own.
export function originLabel(data) {
  return data.inherited && data.origin ? `from ${data.origin}` : null;
}
