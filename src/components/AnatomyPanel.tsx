import { useState } from 'react'
import { useStore, uid } from '../store'
import type { AnatomyCompartment } from '../types'

// CNS starter layout — nested biological hierarchy
const CNS_LAYOUT: Array<Omit<AnatomyCompartment, 'id'>> = [
  { label: 'Cranial Bone',            type: 'cranial_bone',      x: 30,  y: 20,  w: 500, h: 130 },
  { label: 'Skull Bone Marrow',       type: 'skull_bone_marrow', x: 60,  y: 44,  w: 300, h: 90  },
  { label: 'Meninges',                type: 'meninges',          x: 30,  y: 170, w: 500, h: 140 },
  { label: 'Blood Vessel',            type: 'blood_vessel',      x: 440, y: 185, w: 90,  h: 300 },
  { label: 'CSF / Subarachnoid Space',type: 'csf',               x: 30,  y: 330, w: 500, h: 140 },
  { label: 'Brain Parenchyma',        type: 'brain_parenchyma',  x: 60,  y: 356, w: 340, h: 340 },
]

const ANATOMY_COLORS: Record<string, string> = {
  meninges: '#7C3AED', brain_parenchyma: '#0891B2', blood_vessel: '#DC2626',
  csf: '#0D9488', skull_bone_marrow: '#D97706', cranial_bone: '#92400E',
  gut: '#16A34A', lymph_node: '#7C3AED', custom: '#64748B',
}

interface RowProps {
  anatomy: AnatomyCompartment; color: string; cellCount: number; nodeCount: number
  onRename: (l: string) => void; onFocus: () => void; onToggleHide: () => void; onDelete: () => void
  onColorChange: (c: string) => void
}

function AnatomyRow({ anatomy, color, cellCount, nodeCount, onRename, onFocus, onToggleHide, onDelete, onColorChange }: RowProps) {
  const [draft, setDraft] = useState(anatomy.label)
  const dirty = draft !== anatomy.label
  const commit = () => { if (dirty) onRename(draft) }
  return (
    <div className="anatomy-panel-row">
      <input
        type="color"
        value={color}
        onChange={e => onColorChange(e.target.value)}
        title="Change compartment color"
        style={{ width: 20, height: 20, border: 'none', borderRadius: 4, cursor: 'pointer', padding: 0, background: 'none', flexShrink: 0 }}
      />
      <input
        className="anatomy-row-label"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(anatomy.label) }}
        onBlur={commit}
      />
      {dirty && (
        <button className="anatomy-row-btn anatomy-row-accept" onClick={commit} title="Accept rename">✓</button>
      )}
      <span className="anatomy-row-counts">{cellCount}C · {nodeCount}N</span>
      <button className="anatomy-row-btn" onClick={onFocus}>Focus</button>
      <button className="anatomy-row-btn anatomy-row-hide" onClick={onToggleHide}>
        {(anatomy as any).hidden ? 'Show' : 'Hide'}
      </button>
      <button className="anatomy-row-btn anatomy-row-delete" onClick={onDelete}>✕</button>
    </div>
  )
}

interface Props { onClose: () => void }

export default function AnatomyPanel({ onClose }: Props) {
  const hypothesis = useStore(s => s.hypothesis)
  const anatomyCompartments = useStore(s => s.hypothesis?.anatomyCompartments ?? [])
  const anatomyVisible = useStore(s => s.anatomyVisible)
  const setAnatomyVisible = useStore(s => s.setAnatomyVisible)
  const addAnatomy = useStore(s => s.addAnatomy)
  const deleteAnatomy = useStore(s => s.deleteAnatomy)
  const updateAnatomy = useStore(s => s.updateAnatomy)
  const setView = useStore(s => s.setView)
  const cells = useStore(s => s.hypothesis?.cells ?? [])
  const nodes = useStore(s => s.hypothesis?.nodes ?? [])

  if (!hypothesis) return null

  const addCNSLayout = () => {
    // Place layout to the right of existing content
    const allX = [...cells.map(c => c.x + c.w), ...nodes.map(n => n.x + 160), ...anatomyCompartments.map(a => a.x + a.w)]
    const offsetX = allX.length ? Math.max(...allX) + 80 : 0
    CNS_LAYOUT.forEach(a => addAnatomy({ ...a, id: uid('a'), x: a.x + offsetX }))
  }

  const focusOn = (a: AnatomyCompartment) => {
    const W = window.innerWidth - 480, H = window.innerHeight - 60
    const scale = Math.min(1.4, Math.max(0.3, Math.min(W / (a.w + 160), H / (a.h + 160))))
    setView({ scale, x: W / 2 - (a.x + a.w / 2) * scale + 220, y: H / 2 - (a.y + a.h / 2) * scale + 60 })
    onClose()
  }

  // Count cells and nodes per compartment
  const cellCount = (id: string) => cells.filter(c => c.anatomyId === id).length
  const nodeCount = (id: string) => nodes.filter(n => n.anatomyId === id).length

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="anatomy-panel">
        <div className="anatomy-panel-header">
          <h2>Anatomical canvas compartments</h2>
          <button className="anatomy-panel-close" onClick={onClose}>✕</button>
        </div>
        <p className="anatomy-panel-desc">
          Compartments are background zones that organize your canvas. Drag cells and nodes into them to assign anatomy.
        </p>

        <div className="anatomy-panel-toggle">
          <label>
            <input type="checkbox" checked={anatomyVisible} onChange={e => setAnatomyVisible(e.target.checked)} />
            Show anatomy layer
          </label>
        </div>

        <div className="anatomy-panel-actions">
          <button className="btn-sm anatomy-btn-cns" onClick={addCNSLayout}>⊞ Add CNS starter layout</button>
        </div>

        {anatomyCompartments.length > 0 && (
          <div className="anatomy-panel-list">
            <div className="anatomy-panel-list-header">
              <span>Current compartments ({anatomyCompartments.length})</span>
            </div>
            {anatomyCompartments.map(a => {
              const color = a.color ?? ANATOMY_COLORS[a.type] ?? '#64748B'
              const cc = cellCount(a.id), nc = nodeCount(a.id)
              return (
                <AnatomyRow
                  key={a.id}
                  anatomy={a}
                  color={color}
                  cellCount={cc}
                  nodeCount={nc}
                  onRename={label => updateAnatomy(a.id, { label })}
                  onColorChange={color => updateAnatomy(a.id, { color })}
                  onFocus={() => focusOn(a)}
                  onToggleHide={() => updateAnatomy(a.id, { hidden: !((a as any).hidden) } as any)}
                  onDelete={() => deleteAnatomy(a.id)}
                />
              )
            })}
          </div>
        )}

        {anatomyCompartments.length === 0 && (
          <p className="anatomy-panel-empty">No compartments yet. Add the CNS starter layout or use + Region.</p>
        )}
      </div>
    </div>
  )
}
