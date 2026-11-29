import { useRef } from 'react'
import { useStore, uid } from '../store'
import { useDrag, anatomyAtPoint } from '../hooks/useDrag'
import type { Node } from '../types'

const NODE_KIND_COLOR: Record<string, string> = {
  receptor: '#0E7490', ligand: '#0E7490', cytokine: '#0E7490', cytokine_chemokine: '#0E7490',
  hormone: '#0E7490', antibody: '#0E7490',
  mechanism: '#5B5BD6', protein: '#5B5BD6', gene: '#5B5BD6', kinase: '#5B5BD6',
  enzyme: '#5B5BD6', transcription_factor: '#5B5BD6',
  cellular_process: '#16A34A',
  biomarker: '#D97706', biomarker_readout: '#D97706', functional_outcome: '#D97706',
  observation: '#D97706',
}

const NODE_KIND_LABEL: Record<string, string> = {
  receptor: 'receptor', ligand: 'ligand', cytokine_chemokine: 'cytokine/chemokine',
  antibody: 'antibody', mechanism: 'mechanism', protein: 'protein',
  cellular_process: 'process', biomarker: 'biomarker', functional_outcome: 'outcome',
}

interface Props { node: Node }

export default function NodeEl({ node }: Props) {
  const updateNode = useStore(s => s.updateNode)
  const updateNodeSilent = useStore(s => s.updateNodeSilent)
  const pushHistory = useStore(s => s.pushHistory)
  const deleteNode = useStore(s => s.deleteNode)
  const setSelected = useStore(s => s.setSelected)
  const selectedId = useStore(s => s.selectedId)
  const connecting = useStore(s => s.connecting)
  const setConnecting = useStore(s => s.setConnecting)
  const focusedIds = useStore(s => s.focusedIds)
  const addEdge = useStore(s => s.addEdge)
  const tool = useStore(s => s.tool)
  const highlightFilter = useStore(s => s.highlightFilter)
  const edges = useStore(s => s.hypothesis?.edges ?? [])
  const story = useStore(s => s.story)
  const presentIndex = useStore(s => s.presentIndex)
  // Present mode: determine if this node is focused
  const currentSlide = story[presentIndex]
  const inPresentMode = typeof document !== 'undefined' && document.documentElement.classList.contains('presenting')
  const presentFocused = currentSlide?.focusedIds?.length
    ? currentSlide.focusedIds.includes(node.id) ? 'present-focused' : ''
    : 'present-all'

  const isSelected = selectedId === node.id

  // Compute highlight state
  const getNodeValue = (prop: string): string => {
    if (prop === 'kind') return node.kind ?? ''
    if (prop === 'localization') return node.localization ?? ''
    if (prop === 'process_scope') return node.process_scope ?? ''
    if (prop === 'canvas_role') return node.canvas_role ?? ''
    if (prop === 'anatomy') return node.anatomyId ?? ''
    if (prop === 'riskFactor') return node.riskFactor ? 'true' : 'false'
    if (prop === 'driver') return node.driver ? 'true' : 'false'
    return ''
  }

  let hlClass = ''
  if (highlightFilter.length > 0) {
    const isMatch = highlightFilter.some(f => {
      if (f.prop === 'edge_type' || f.prop === 'edge_evidence') {
        const edgeProp = f.prop === 'edge_type' ? 'type' : 'evidenceStatus'
        return edges.some(e =>
          (e.from === node.id || e.to === node.id) &&
          ((e as any)[edgeProp] ?? 'proposed') === f.value
        )
      }
      return getNodeValue(f.prop) === f.value
    })
    hlClass = isMatch ? 'hl-match' : 'hl-dim'
  }

  const origRef = useRef({ x: node.x, y: node.y })
  // Always up-to-date node position for use in callbacks
  const nodePosRef = useRef({ x: node.x, y: node.y })
  nodePosRef.current = { x: node.x, y: node.y }
  // Push to history only once per drag, on first actual movement
  const historyPushedRef = useRef(false)

  const { onPointerDown } = useDrag({
    onMove: (dx, dy) => {
      if (!historyPushedRef.current) {
        pushHistory()  // snapshot once — before first move of this drag
        historyPushedRef.current = true
      }
      updateNodeSilent(node.id, {
        x: Math.round(origRef.current.x + dx),
        y: Math.round(origRef.current.y + dy),
      })
    },
    onEnd: () => {
      historyPushedRef.current = false
      origRef.current = { x: nodePosRef.current.x, y: nodePosRef.current.y }
      const state = useStore.getState()
      const compartments = state.hypothesis?.anatomyCompartments ?? []
      const cells = state.hypothesis?.cells ?? []
      // Read fresh position from store
      const freshNode = state.hypothesis?.nodes.find(n => n.id === node.id)
      const fx = freshNode?.x ?? nodePosRef.current.x
      const fy = freshNode?.y ?? nodePosRef.current.y
      // Node center point
      const nx = fx + 95, ny = fy + 30
      // Check if dropped inside a cell box
      const hitCell = cells.find(c =>
        nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h
      )
      // Check anatomy compartment (use cell's anatomyId if inside a cell)
      const hitAnatomy = anatomyAtPoint(nx, ny, compartments)
      // Silent: history was already pushed on first move
      updateNodeSilent(node.id, {
        cellId: hitCell?.id ?? '',
        anatomyId: hitCell ? (hitCell.anatomyId ?? '') : (hitAnatomy?.id ?? ''),
      })
    },
  })

  const handlePointerDown = (e: React.PointerEvent) => {
    if (tool === 'connect') {
      e.stopPropagation()
      if (!connecting) {
        setConnecting(node.id)
      } else if (connecting !== node.id) {
        addEdge({ id: uid('e'), from: connecting, to: node.id, type: 'unknown', evidenceStatus: 'proposed', confidence: 50 })
        setConnecting(null)
      }
      return
    }
    origRef.current = { x: node.x, y: node.y }
    setSelected(node.id)
    onPointerDown(e)
  }

  const color = NODE_KIND_COLOR[node.kind] ?? '#5B5BD6'
  const kindLabel = NODE_KIND_LABEL[node.kind] ?? node.kind
  const dimClass = focusedIds.length > 0
    ? (focusedIds.includes(node.id) ? 'focused' : 'dimmed')
    : ''

  return (
    <div
      className={`node-el node ${isSelected ? 'selected' : ''} ${connecting === node.id ? 'connecting-source' : ''} ${hlClass} ${presentFocused} ${dimClass}`}
      data-id={node.id}
      data-kind={node.kind}
      style={{
        position: 'absolute',
        left: node.x,
        top: node.y,
        '--node-color': color,
        cursor: tool === 'connect' ? 'crosshair' : 'grab',
      } as React.CSSProperties}
      onPointerDown={handlePointerDown}
      onClick={e => { e.stopPropagation(); if (tool !== 'connect') setSelected(node.id) }}
    >
      <div className="node-label">{node.label}</div>
      <div className="node-kind">{kindLabel}</div>
      {node.localization && <div className="node-loc">{node.localization}</div>}

      {isSelected && tool === 'select' && (
        <button
          className="node-delete-btn"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); deleteNode(node.id) }}
        >×</button>
      )}
    </div>
  )
}
