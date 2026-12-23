import React, { useEffect, useMemo } from 'react';
import { ReactFlow, Background, BackgroundVariant, Controls, useReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useTheme } from 'next-themes';
import { nodeTypes, EditContext } from '@/nodes.jsx';
import { api } from '@/api.js';
import { layout } from '@/layout.js';

function Inner({ graph, highlight, selectedLink, onSelectLink, scopeId, edit }) {
  const { resolvedTheme } = useTheme();
  const { fitView } = useReactFlow();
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
          ...e, type: 'default', animated: lit, className: lit ? 'on' : '',
          labelStyle: { fontSize: 11 },
          style: hasPath && !lit ? { opacity: 0.2 } : undefined,
        };
      }),
    };
  }, [graph, highlight, selectedLink]);

  // Start at the scan, not a thumbnail of the entire flow. Controls still offer fit-to-view.
  useEffect(() => {
    const t = setTimeout(() => fitView({
      nodes: [{ id: 'scope' }, { id: 'request' }], minZoom: 0.65, maxZoom: 1, padding: 0.12,
    }), 30);
    return () => clearTimeout(t);
  }, [scopeId, fitView]);

  // A scan result zooms to the winning path so it stays readable on wide graphs.
  useEffect(() => {
    if (!highlight?.length) return undefined;
    const t = setTimeout(() => fitView({ nodes: highlight.map((id) => ({ id })), padding: 0.35, maxZoom: 1, duration: 500 }), 60);
    return () => clearTimeout(t);
  }, [highlight, fitView]);

  const ctx = useMemo(() => ({
    api, canEdit: !!edit?.canEdit, tid: edit?.tid, sid: scopeId, ownRules: edit?.ownRules || {},
    reload: edit?.reload || (() => {}),
    links: Object.fromEntries(graph.nodes.filter((n) => n.type === 'link').map((n) => [n.data.ref, n.data])),
  }), [graph, edit, scopeId]);

  return (
    <EditContext.Provider value={ctx}>
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.2 }} minZoom={0.2}
      colorMode={resolvedTheme === 'dark' ? 'dark' : 'light'}
      nodesDraggable={false} nodesConnectable={false} proOptions={{ hideAttribution: true }}
      onNodeClick={(_, n) => n.type === 'link' && onSelectLink(n.id.replace('link:', ''))}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--graph-dots)" />
      <Controls showInteractive={false} position="bottom-left" />
    </ReactFlow>
    </EditContext.Provider>
  );
}

export default function GraphView(props) {
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}
