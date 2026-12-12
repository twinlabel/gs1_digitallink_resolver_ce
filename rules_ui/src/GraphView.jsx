import React, { useMemo } from 'react';
import { ReactFlow, Background, Controls, MiniMap } from '@xyflow/react';
import { nodeTypes } from './nodes.jsx';
import { layout } from './layout.js';

export default function GraphView({ graph, highlight, selectedLink, onSelectLink }) {
  const { nodes, edges } = useMemo(() => {
    const laid = layout(graph);
    const on = new Set(highlight || []);
    const hasPath = on.size > 0;
    return {
      nodes: laid.nodes.map((n) => ({
        ...n,
        selected: n.id === `link:${selectedLink}`,
        data: { ...n.data, highlight: on.has(n.id), dim: hasPath && !on.has(n.id) },
      })),
      edges: laid.edges.map((e) => {
        const lit = on.has(e.source) && on.has(e.target);
        return {
          ...e, type: 'smoothstep', animated: lit, className: lit ? 'on' : '',
          labelStyle: { fontSize: 11, fill: '#5A5F7A' },
          style: hasPath && !lit ? { opacity: 0.25 } : undefined,
        };
      }),
    };
  }, [graph, highlight, selectedLink]);

  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.2}
      nodesDraggable={false} nodesConnectable={false}
      onNodeClick={(_, n) => n.type === 'link' && onSelectLink(n.id.replace('link:', ''))}
    >
      <Background color="#D5D8E6" />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor="#4D4DD0" />
    </ReactFlow>
  );
}
