import { useRef } from 'react'
import { useStore } from '../store'
import { useDrag, anatomyAtPoint } from '../hooks/useDrag'
import type { Cell } from '../types'

interface Props { cell: Cell }

export default function CellEl({ cell }: Props) {
  const updateCell = useStore(s => s.updateCell)
  const deleteCell = useStore(s => s.deleteCell)
  const setSelected = useStore(s => s.setSelected)
  const selectedId = useStore(s => s.selectedId)
  const highlightFilter = useStore(s => s.highlightFilter)
  const story = useStore(s => s.story)
  const presentIndex = useStore(s => s.presentIndex)
  const isSelected = selectedId === cell.id
  // Present mode focus class
  const currentSlide = story[presentIndex]
  const presentFocused = currentSlide?.focusedIds?.length
    ? currentSlide.focusedIds.includes(cell.id) ? 'present-focused' : ''
    : 'present-all'

  // Highlight: cells filter by type or anatomy
  const getCellValue = (prop: string): string => {
    if (prop === 'type' || prop === 'kind') return cell.type ?? ''
    if (prop === 'anatomy') return cell.anatomyId ?? ''
    return ''
  }
  const hlClass = highlightFilter.length > 0
    ? (highlightFilter.some(f => getCellValue(f.prop) === f.value) ? 'hl-match' : 'hl-dim')
    : ''

  const origRef = useRef({ x: cell.x, y: cell.y })
  const cellPosRef = useRef({ x: cell.x, y: cell.y })
  cellPosRef.current = { x: cell.x, y: cell.y }

  // Snapshot child node positions at drag start
  const nodeOrigRef = useRef<Record<string, { x: number; y: number }>>({})

  const { onPointerDown } = useDrag({
    onMove: (dx, dy) => {
      updateCell(cell.id, {
        x: Math.round(origRef.current.x + dx),
        y: Math.round(origRef.current.y + dy),
      })
      // Move child nodes with cell
      const updateNode = useStore.getState().updateNode
      Object.entries(nodeOrigRef.current).forEach(([nid, orig]) => {
        updateNode(nid, { x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) })
      })
    },
    onEnd: () => {
      origRef.current = { x: cellPosRef.current.x, y: cellPosRef.current.y }
      const compartments = useStore.getState().hypothesis?.anatomyCompartments ?? []
      const cx = cellPosRef.current.x + (cell.w ?? 240) / 2
      const cy = cellPosRef.current.y + (cell.h ?? 170) / 2
      const hit = anatomyAtPoint(cx, cy, compartments)
      updateCell(cell.id, { anatomyId: hit?.id ?? '' })
      nodeOrigRef.current = {}
    },
  })

  const handlePointerDown = (e: React.PointerEvent) => {
    // Snapshot child node positions NOW, before drag starts
    const nodes = useStore.getState().hypothesis?.nodes ?? []
    const snap: Record<string, { x: number; y: number }> = {}
    nodes.forEach(n => { if (n.cellId === cell.id) snap[n.id] = { x: n.x, y: n.y } })
    nodeOrigRef.current = snap
    origRef.current = { x: cell.x, y: cell.y }
    setSelected(cell.id)
    onPointerDown(e)
  }

  // Resize handle drag
  const resizeOrigRef = useRef({ w: cell.w, h: cell.h })
  const { onPointerDown: onResizeDown } = useDrag({
    onMove: (dx, dy) => {
      updateCell(cell.id, {
        w: Math.max(180, Math.round(resizeOrigRef.current.w + dx)),
        h: Math.max(120, Math.round(resizeOrigRef.current.h + dy)),
      })
    },
    onEnd: () => { resizeOrigRef.current = { w: cell.w, h: cell.h } },
  })

  const anatomyCompartments = useStore(s => s.hypothesis?.anatomyCompartments ?? [])
  const anatomy = anatomyCompartments.find(a => a.id === cell.anatomyId)

  const cellTypeLabel: Record<string, string> = {
    b_cell: 'B CELL', peyers_patch: "PEYER'S PATCH", plasma_cell: 'PLASMA CELL', cd4_t_cell: 'CD4+ T CELL',
    cd8_t_cell: 'CD8+ T CELL', nk_cell: 'NK CELL', macrophage: 'MACROPHAGE',
    dendritic_cell: 'DENDRITIC CELL', neutrophil: 'NEUTROPHIL', neuron: 'NEURON',
    microglia: 'MICROGLIA', astrocyte: 'ASTROCYTE', epithelial: 'EPITHELIAL',
    endothelial: 'ENDOTHELIAL', other: 'CELL',
  }

  const typeIcon: Record<string, string> = {
    b_cell: 'Y', peyers_patch: 'PP', plasma_cell: 'PC', cd4_t_cell: 'T4', cd8_t_cell: 'T8',
    nk_cell: 'NK', macrophage: 'Mφ', dendritic_cell: 'DC', microglia: 'μ',
    neuron: 'N', astrocyte: 'A', endothelial: 'E', neutrophil: 'Ne',
    epithelial: 'Ep', other: '○',
  }

  return (
    <div
      className={`cell-el cell-box ${isSelected ? 'selected' : ''} ${hlClass} ${presentFocused}`}
      data-id={cell.id}
      style={{
        position: 'absolute',
        left: cell.x,
        top: cell.y,
        width: cell.w,
        height: cell.h,
        '--cell-color': cell.color,
        cursor: 'grab',
      } as React.CSSProperties}
      onPointerDown={handlePointerDown}
      onClick={e => { e.stopPropagation(); setSelected(cell.id) }}
    >
      <div className="cell-type-badge">{typeIcon[cell.type ?? 'other'] ?? '○'}</div>
      <div className="cell-label">{cell.label}</div>
      <div className="cell-type-tag">{cellTypeLabel[cell.type ?? 'other'] ?? (cell.type ?? 'cell').toUpperCase()}</div>
      {anatomy && <div className="cell-anatomy-pill">{anatomy.label}</div>}

      {isSelected && (
        <button
          className="cell-delete-btn"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); deleteCell(cell.id) }}
        >×</button>
      )}

      {/* Resize handle */}
      <div
        className="cell-resize-handle"
        onPointerDown={e => { e.stopPropagation(); resizeOrigRef.current = { w: cell.w, h: cell.h }; onResizeDown(e) }}
      />
    </div>
  )
}
