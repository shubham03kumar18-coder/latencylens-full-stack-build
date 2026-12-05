'use client'
import { useEffect, useMemo } from 'react'
import { ReactFlow, Background, Controls, Handle, Position, MarkerType, useNodesState, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Activity, Database, Globe, Server, Zap } from 'lucide-react'
import { dependencies, services, status, type Simulation } from '@/lib/latency/engine'

type GraphNode = Node<{ label: string; kind: string; latency: number; risk: number; error: number; trend: string; selected: boolean }, 'service'>
function ServiceNode({ data }: NodeProps<GraphNode>) {
  const Icon = data.kind === 'DATABASE' ? Database : data.kind === 'CACHE' ? Zap : data.kind === 'GATEWAY' ? Globe : Server
  const level = status(data.risk).toLowerCase().replace(' ', '-')
  return <div className={`graph-node ${data.selected ? 'graph-node-selected' : ''}`}>
    <Handle type="target" position={Position.Left} />
    <div className="node-top"><span className="node-icon"><Icon size={15} /></span><span className={`status-dot ${level}`} /></div>
    <strong>{data.label}</strong><span className="node-kind">{data.kind}</span>
    <div className="node-bottom"><span>{Math.round(data.latency)} <small>ms</small></span><span className={`risk-text ${level}`}>{Math.round(data.risk)}% risk</span></div><div className="node-signals">{data.error.toFixed(1)}% errors · {data.trend}</div>
    <Handle type="source" position={Position.Right} />
  </div>
}
const nodeTypes = { service: ServiceNode }
export function Topology({ simulation, selected, onSelect, expanded = false }: { simulation: Simulation; selected: string | null; onSelect: (id: string) => void; expanded?: boolean }) {
  const initial = useMemo(() => services.map(s => ({ id: s.id, type: 'service' as const, position: { x: s.x, y: s.y }, data: { label: s.name, kind: s.kind, latency: s.baseline, risk: 0, error: 0, trend: 'stable', selected: false } })), [])
  const [nodes, setNodes, onNodesChange] = useNodesState<GraphNode>(initial)
  useEffect(() => { setNodes(current => current.map(node => { const m = simulation.histories[node.id].at(-1)!; return { ...node, data: { ...node.data, latency: m.latency, risk: m.risk, error: m.error, trend: m.trend, selected: node.id === selected } } })) }, [simulation, selected, setNodes])
  const edges = useMemo(() => dependencies.map((edge, index) => { const risk = simulation.histories[edge.target].at(-1)?.risk ?? 0; return { id: `${edge.source}-${edge.target}-${index}`, source: edge.source, target: edge.target, type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: risk >= 45 ? 'var(--warning)' : 'var(--graph-line)' }, animated: risk >= 25, style: { stroke: risk >= 45 ? 'var(--warning)' : 'var(--graph-line)', strokeWidth: risk >= 25 ? 2 : 1.5 } } }), [simulation])
  return <div className={`topology-canvas ${expanded ? 'expanded' : ''}`} aria-label="Interactive service dependency graph">
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onNodeClick={(_, node) => onSelect(node.id)} fitView fitViewOptions={{ padding: .2 }} minZoom={.35} maxZoom={1.5} proOptions={{ hideAttribution: true }} nodesConnectable={false}>
      <Background gap={22} size={1} color="var(--graph-dot)" /><Controls showInteractive={false} />
    </ReactFlow>
    <div className="graph-hint"><Activity size={13} /> Select a service to inspect</div>
  </div>
}
