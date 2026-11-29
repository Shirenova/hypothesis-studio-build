import { useRef } from 'react'
import { useStore } from '../store'
import { useDrag } from '../hooks/useDrag'
import type { AnatomyCompartment } from '../types'

const ANATOMY_COLORS: Record<string, string> = {
  meninges: '#7C3AED', brain_parenchyma: '#0891B2', blood_vessel: '#DC2626',
  csf: '#0D9488', skull_bone_marrow: '#D97706', cranial_bone: '#92400E',
  gut: '#16A34A', lymph_node: '#7C3AED', custom: '#64748B',
}

interface Props { anatomy: AnatomyCompartment }

export default function AnatomyEl({ anatomy }: Props) {
  const updateAnatomy = useStore(s => s.updateAnatomy)
  const deleteAnatomy = useStore(s => s.deleteAnatomy)
  const selectedId = useStore(s => s.selectedId)
  const setSelected = useStore(s => s.setSelected)
  const isSelected = selectedId === anatomy.id

  const updateCell = useStore(s => s.updateCell)
  const updateNode = useStore(s => s.updateNode)
  // snapshot child positions at drag start (by anatomy id, not full hypothesis)
  const childOrig = useRef<{ cells: {id:string;x:number;y:number}[]; nodes: {id:string;x:number;y:number}[] }>({ cells: [], nodes: [] })

  const origPos = useRef({ x: anatomy.x, y: anatomy.y })
  const origSize = useRef({ w: anatomy.w, h: anatomy.h })

  // Body drag — also moves children
  const { onPointerDown: onBodyDown } = useDrag({
    onMove: (dx, dy) => {
      updateAnatomy(anatomy.id, {
        x: Math.round(origPos.current.x + dx),
        y: Math.round(origPos.current.y + dy),
      })
      childOrig.current.cells.forEach(c => updateCell(c.id, { x: Math.round(c.x + dx), y: Math.round(c.y + dy) }))
      childOrig.current.nodes.forEach(n => updateNode(n.id, { x: Math.round(n.x + dx), y: Math.round(n.y + dy) }))
    },
    onEnd: () => { origPos.current = { x: anatomy.x, y: anatomy.y } },
  })

  // Resize drag
  const { onPointerDown: onResizeDown } = useDrag({
    onMove: (dx, dy) => updateAnatomy(anatomy.id, {
      w: Math.max(220, Math.round(origSize.current.w + dx)),
      h: Math.max(100, Math.round(origSize.current.h + dy)),
    }),
    onEnd: () => { origSize.current = { w: anatomy.w, h: anatomy.h } },
  })

  const color = anatomy.color ?? ANATOMY_COLORS[anatomy.type] ?? ANATOMY_COLORS.custom

  return (
    <div
      className={`anatomy-compartment ${isSelected ? 'selected' : ''}`}
      data-anatomy-id={anatomy.id}
      style={{
        position: 'absolute',
        left: anatomy.x,
        top: anatomy.y,
        width: anatomy.w,
        height: anatomy.h,
        '--anatomy-color': color,
      } as React.CSSProperties}
      onPointerDown={e => {
        if ((e.target as HTMLElement).closest('.anatomy-resize, .anatomy-delete-btn')) return
        origPos.current = { x: anatomy.x, y: anatomy.y }
        // snapshot all children belonging to this anatomy
        const h = useStore.getState().hypothesis
        childOrig.current = {
          cells: (h?.cells ?? []).filter(c => c.anatomyId === anatomy.id).map(c => ({ id: c.id, x: c.x, y: c.y })),
          nodes: (h?.nodes ?? []).filter(n => n.anatomyId === anatomy.id).map(n => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 })),
        }
        setSelected(anatomy.id)
        onBodyDown(e)
      }}
    >
      <div className="anatomy-label">
        <span>{anatomy.label}</span>
        <small>{anatomy.type.replace(/_/g, ' ')}</small>
      </div>

      {isSelected && (
        <button
          className="anatomy-delete-btn"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => {
            e.stopPropagation()
            deleteAnatomy(anatomy.id)
          }}
        >×</button>
      )}

      <div
        className="anatomy-resize"
        onPointerDown={e => {
          e.stopPropagation()
          origSize.current = { w: anatomy.w, h: anatomy.h }
          onResizeDown(e)
        }}
      />
    </div>
  )
}
