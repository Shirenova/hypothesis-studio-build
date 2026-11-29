import { useStore } from '../store'

// Find the point on the border of a node box closest to a target point
function nodeEdgePoint(nx: number, ny: number, nw: number, nh: number, target: { x: number; y: number }) {
  const cx = nx + nw / 2
  const cy = ny + nh / 2
  const dx = target.x - cx
  const dy = target.y - cy
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return { x: cx, y: cy }
  const scaleX = dx !== 0 ? (nw / 2) / Math.abs(dx) : Infinity
  const scaleY = dy !== 0 ? (nh / 2) / Math.abs(dy) : Infinity
  const scale = Math.min(scaleX, scaleY)
  return { x: cx + dx * scale, y: cy + dy * scale }
}

export default function EdgeLayer() {
  const hypothesis = useStore(s => s.hypothesis)
  const selectedEdgeId = useStore(s => s.selectedEdgeId)
  const setSelectedEdge = useStore(s => s.setSelectedEdge)
  const deleteEdge = useStore(s => s.deleteEdge)
  const highlightFilter = useStore(s => s.highlightFilter)
  const focusedIds = useStore(s => s.focusedIds)

  if (!hypothesis) return null

  const nodes = hypothesis.nodes
  const edges = hypothesis.edges

  // Build set of highlighted node IDs (from highlight filter or story focus)
  const highlightedNodeIds = new Set<string>()
  if (highlightFilter.length > 0) {
    nodes.forEach(node => {
      const isMatch = highlightFilter.some(f => {
        if (f.prop === 'kind') return node.kind === f.value
        if (f.prop === 'status') return (node as any).status === f.value
        if (f.prop === 'canvas_role') return (node as any).canvas_role === f.value
        return false
      })
      if (isMatch) highlightedNodeIds.add(node.id)
    })
  }
  if (focusedIds.length > 0) {
    focusedIds.forEach(id => highlightedNodeIds.add(id))
  }
  const isFiltering = highlightedNodeIds.size > 0

  const edgeColor = (type: string) => {
    if (type === 'inhibit' || type === 'inhibition') return '#E14E61'
    if (type === 'activate' || type === 'activation') return '#16A34A'
    if (type === 'phosphorylation') return '#2563EB'
    return '#8B92A5'
  }

  const evidenceStyle = (status?: string): { dasharray?: string; opacity: number; extraColor?: string } => {
    if (status === 'proposed')  return { dasharray: '6,4',    opacity: 0.55 }
    if (status === 'supported') return { dasharray: '8,3',    opacity: 0.8 }
    if (status === 'strong')    return { dasharray: undefined, opacity: 1 }
    if (status === 'disputed')  return { dasharray: '2,4',    opacity: 0.45, extraColor: '#E14E61' }
    return { dasharray: '6,4', opacity: 0.55 }
  }

  return (
    <svg
      style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}
    >
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#8B92A5" />
        </marker>
        <marker id="arrow-green" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#16A34A" />
        </marker>
        <marker id="arrow-red" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#E14E61" />
        </marker>
        <marker id="arrow-blue" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#2563EB" />
        </marker>
      </defs>
      {edges.map(edge => {
        const fromNode = nodes.find(x => x.id === edge.from)
        const toNode = nodes.find(x => x.id === edge.to)
        if (!fromNode || !toNode) return null

        // Read actual DOM size for precise border attachment
        const fromEl = document.querySelector(`[data-id="${fromNode.id}"]`) as HTMLElement | null
        const toEl   = document.querySelector(`[data-id="${toNode.id}"]`)   as HTMLElement | null
        const fw = fromEl?.offsetWidth  ?? 130, fh = fromEl?.offsetHeight ?? 52
        const tw = toEl?.offsetWidth    ?? 130, th = toEl?.offsetHeight   ?? 52

        const fromCenter = { x: fromNode.x + fw / 2, y: fromNode.y + fh / 2 }
        const toCenter   = { x: toNode.x   + tw / 2, y: toNode.y   + th / 2 }

        const a = nodeEdgePoint(fromNode.x, fromNode.y, fw, fh, toCenter)
        const b = nodeEdgePoint(toNode.x,   toNode.y,   tw, th, fromCenter)

        const isSelected = selectedEdgeId === edge.id
        const ev = evidenceStyle(edge.evidenceStatus)
        const color = ev.extraColor ?? edgeColor(edge.type)
        // Dim arrow if filtering is active and neither endpoint is highlighted
        const isConnectedToHighlight = isFiltering && (highlightedNodeIds.has(edge.from) || highlightedNodeIds.has(edge.to))
        const edgeOpacity = isFiltering ? (isConnectedToHighlight ? ev.opacity : 0.07) : ev.opacity
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2

        const arrowMarker = edge.type === 'activate' || edge.type === 'activation' ? 'url(#arrow-green)'
          : edge.type === 'inhibit' || edge.type === 'inhibition' ? 'url(#arrow-red)'
          : edge.type === 'phosphorylation' ? 'url(#arrow-blue)'
          : 'url(#arrow)'

        return (
          <g key={edge.id} style={{ pointerEvents: 'stroke' }}>
            {/* Wide invisible hit area */}
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="transparent" strokeWidth={14}
              style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
              onClick={e => { e.stopPropagation(); setSelectedEdge(isSelected ? null : edge.id) }}
            />
            {/* Visible edge */}
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={color} strokeWidth={isSelected ? 2.5 : 1.5}
              strokeDasharray={ev.dasharray}
              strokeOpacity={edgeOpacity}
              markerEnd={arrowMarker}
              style={{ pointerEvents: 'none' }}
            />
            {isSelected && (
              <>
                <text x={mx} y={my - 10} textAnchor="middle" fontSize={10} fill={color} style={{ pointerEvents: 'none', userSelect: 'none' }}>
                  {edge.label || edge.type}
                </text>
                {/* Delete button — no confirm */}
                <circle cx={mx} cy={my + 8} r={10} fill="#1a2238" stroke={color} strokeWidth={1.5}
                  style={{ cursor: 'pointer', pointerEvents: 'all' }}
                  onClick={e => { e.stopPropagation(); deleteEdge(edge.id) }} />
                <text x={mx} y={my + 13} textAnchor="middle" fontSize={13} fill={color} fontWeight="bold"
                  style={{ pointerEvents: 'none', userSelect: 'none' }}>×</text>
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}
