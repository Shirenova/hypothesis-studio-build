import { useState } from 'react'
import { useStore, uid } from '../store'
import type { Node, Cell, AnatomyCompartment } from '../types'

const CELL_TYPES = [
  ['b_cell', 'B Cell'], ['plasma_cell', 'Plasma Cell'], ['cd4_t_cell', 'CD4+ T Cell'],
  ['cd8_t_cell', 'CD8+ T Cell'], ['nk_cell', 'NK Cell'], ['macrophage', 'Macrophage'],
  ['dendritic_cell', 'Dendritic Cell'], ['microglia', 'Microglia'], ['neuron', 'Neuron'],
  ['astrocyte', 'Astrocyte'], ['endothelial', 'Endothelial'], ['other', 'Other Cell'],
]

const NODE_KINDS = [
  ['receptor', 'Receptor'], ['ligand', 'Ligand'], ['cytokine_chemokine', 'Cytokine/Chemokine'],
  ['antibody', 'Antibody'], ['protein', 'Protein'], ['mechanism', 'Mechanism'],
  ['gene', 'Gene'], ['kinase', 'Kinase'], ['enzyme', 'Enzyme'],
  ['cellular_process', 'Cellular Process'], ['biomarker', 'Biomarker'], ['functional_outcome', 'Outcome'],
]

const ANATOMY_TYPES = [
  ['meninges', 'Meninges'], ['brain_parenchyma', 'Brain Parenchyma'], ['blood_vessel', 'Blood Vessel'],
  ['csf', 'CSF / Subarachnoid Space'], ['skull_bone_marrow', 'Skull Bone Marrow'],
  ['cranial_bone', 'Cranial Bone'], ['gut', 'Gut / GALT'], ['lymph_node', 'Lymph Node'],
  ['custom', 'Custom Region'],
]

const CELL_COLORS: Record<string, string> = {
  b_cell: '#6b73d2', plasma_cell: '#d4874a', cd4_t_cell: '#4a9d7e',
  cd8_t_cell: '#4a9d7e', nk_cell: '#9d4a7a', macrophage: '#7a4a9d',
  microglia: '#7a4a9d', neuron: '#d4a84a', other: '#6b73d2',
}

// Highlight filter options: [prop, value, label]
const HIGHLIGHT_OPTIONS: [string, string, string][] = [
  ['kind', 'receptor', 'Receptors'],
  ['kind', 'ligand', 'Ligands'],
  ['kind', 'antibody', 'Antibodies'],
  ['kind', 'cytokine_chemokine', 'Cytokines / Chemokines'],
  ['kind', 'protein', 'Proteins'],
  ['kind', 'mechanism', 'Mechanisms'],
  ['kind', 'cellular_process', 'Cellular Processes'],
  ['kind', 'biomarker', 'Biomarkers'],
  ['kind', 'functional_outcome', 'Outcomes'],
  ['localization', 'extracellular', 'Extracellular'],
  ['localization', 'membrane', 'Membrane'],
  ['localization', 'intracellular', 'Intracellular'],
  ['localization', 'nuclear', 'Nuclear'],
  ['canvas_role', 'mechanistic', 'Mechanistic'],
  ['canvas_role', 'readout', 'Readouts'],
  ['riskFactor', 'true', 'LOAD Risk Factors'],
  ['driver', 'true', 'AD Drivers'],
  ['type', 'b_cell', 'B Cells'],
  ['type', 'plasma_cell', 'Plasma Cells'],
  ['type', 'cd4_t_cell', 'CD4+ T Cells'],
  ['type', 'microglia', 'Microglia'],
  ['type', 'neuron', 'Neurons'],
  // Edge filters (prop starts with 'edge_')
  ['edge_type', 'activate', 'Activating connections'],
  ['edge_type', 'inhibit', 'Inhibiting connections'],
  ['edge_type', 'phosphorylation', 'Phosphorylation connections'],
  ['edge_type', 'unknown', 'Unspecified connections'],
  ['edge_evidence', 'proposed', 'Proposed connections'],
  ['edge_evidence', 'supported', 'Supported connections'],
  ['edge_evidence', 'strong', 'Strong connections'],
  ['edge_evidence', 'disputed', 'Disputed connections'],
]

interface TopbarProps { onToggleTheme?: () => void; theme?: 'dark' | 'light'; onShowRegions?: () => void; onShowPending?: () => void; onShowStory?: () => void; pendingCount?: number; storyCount?: number }

export default function Topbar({ onToggleTheme, theme, onShowRegions, onShowPending, onShowStory, pendingCount = 0, storyCount = 0 }: TopbarProps = {}) {
  const hypothesis = useStore(s => s.hypothesis)
  const dirty = useStore(s => s.dirty)
  const saveHypothesis = useStore(s => s.saveHypothesis)
  const tool = useStore(s => s.tool)
  const setTool = useStore(s => s.setTool)
  const addCell = useStore(s => s.addCell)
  const addNode = useStore(s => s.addNode)
  const addAnatomy = useStore(s => s.addAnatomy)
  const view = useStore(s => s.view)
  const setView = useStore(s => s.setView)
  const highlightFilter = useStore(s => s.highlightFilter)
  const setHighlightFilter = useStore(s => s.setHighlightFilter)
  const undo = useStore(s => s.undo)
  const redo = useStore(s => s.redo)
  const canUndo = useStore(s => s.history.length > 0)
  const canRedo = useStore(s => s.future.length > 0)

  const [showAddCell, setShowAddCell] = useState(false)
  const [showAddNode, setShowAddNode] = useState(false)
  const [showAddAnatomy, setShowAddAnatomy] = useState(false)
  const [nodeLabel, setNodeLabel] = useState('')
  const [nodeKind, setNodeKind] = useState('receptor')
  const [cellType, setCellType] = useState('b_cell')
  const [cellLabel, setCellLabel] = useState('')
  const [anatomyType, setAnatomyType] = useState('meninges')
  const [anatomyLabel, setAnatomyLabel] = useState('')

  // Calculate a free position near the center of the current view
  const centerPos = () => {
    const cx = (window.innerWidth / 2 - view.x) / view.scale
    const cy = (window.innerHeight / 2 - view.y) / view.scale
    return { x: Math.round(cx - 110), y: Math.round(cy - 80) }
  }

  const handleAddCell = () => {
    if (!cellLabel.trim()) return
    const pos = centerPos()
    const cell: Cell = { id: uid('c'), label: cellLabel.trim(), type: cellType, x: pos.x, y: pos.y, w: 240, h: 170, color: CELL_COLORS[cellType] ?? '#6b73d2' }
    addCell(cell)
    setShowAddCell(false)
    setCellLabel('')
  }

  const handleAddNode = () => {
    if (!nodeLabel.trim()) return
    const pos = centerPos()
    const node: Node = { id: uid('n'), label: nodeLabel.trim(), kind: nodeKind, x: pos.x, y: pos.y, localization: 'extracellular', process_scope: 'intercellular', canvas_role: 'mechanistic' }
    addNode(node)
    setShowAddNode(false)
    setNodeLabel('')
  }

  const handleAddAnatomy = () => {
    const label = anatomyLabel.trim() || (ANATOMY_TYPES.find(([t]) => t === anatomyType)?.[1] ?? 'Region')
    const pos = centerPos()
    const a: AnatomyCompartment = { id: uid('a'), label, type: anatomyType, x: pos.x - 100, y: pos.y - 80, w: 500, h: 320 }
    addAnatomy(a)
    setShowAddAnatomy(false)
    setAnatomyLabel('')
  }

  const fitAll = () => {
    if (!hypothesis) return
    const allX = [...hypothesis.cells.map(c => c.x), ...hypothesis.nodes.map(n => n.x), ...hypothesis.anatomyCompartments.map(a => a.x)]
    const allY = [...hypothesis.cells.map(c => c.y), ...hypothesis.nodes.map(n => n.y), ...hypothesis.anatomyCompartments.map(a => a.y)]
    if (!allX.length) return
    const pad = 60
    const minX = Math.min(...allX) - pad
    const minY = Math.min(...allY) - pad
    const maxX = Math.max(...hypothesis.cells.map(c => c.x + c.w), ...hypothesis.nodes.map(n => n.x + 200), ...hypothesis.anatomyCompartments.map(a => a.x + a.w)) + pad
    const maxY = Math.max(...hypothesis.cells.map(c => c.y + c.h), ...hypothesis.nodes.map(n => n.y + 80), ...hypothesis.anatomyCompartments.map(a => a.y + a.h)) + pad
    // Use the actual canvas element size for precision
    const canvasEl = document.querySelector('.canvas') as HTMLElement | null
    const W = canvasEl ? canvasEl.clientWidth  : window.innerWidth  - 220 - 280
    const H = canvasEl ? canvasEl.clientHeight : window.innerHeight - 48
    const contentW = maxX - minX
    const contentH = maxY - minY
    const scale = Math.min(1.4, Math.max(0.1, Math.min(W / contentW, H / contentH)))
    // Center the content inside the canvas
    const x = (W - contentW * scale) / 2 - minX * scale
    const y = (H - contentH * scale) / 2 - minY * scale
    setView({ scale, x, y })
  }

  return (
    <header className="topbar">
      <div className="topbar-brand">Hypothesis <span>Studio</span> <small>v2</small></div>

      {hypothesis && (
        <>
          {/* Tool buttons */}
          <div className="tool-group">
            <button className={`tool-btn ${tool === 'select' ? 'active' : ''}`} onClick={() => setTool('select')} title="Select & drag (S)">↖ Select</button>
            <button className={`tool-btn ${tool === 'pan' ? 'active' : ''}`} onClick={() => setTool('pan')} title="Pan canvas (P)">✥ Pan</button>
            <button className={`tool-btn ${tool === 'connect' ? 'active' : ''}`} onClick={() => setTool('connect')} title="Draw edge (C)">↗ Connect</button>
          </div>

          <div className="topbar-sep" />

          {/* Undo / Redo */}
          <button className="btn-sm" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↩</button>
          <button className="btn-sm" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↪</button>

          <div className="topbar-sep" />

          {/* Add buttons */}
          <button className="btn-sm" onClick={() => { onShowRegions?.(); setShowAddCell(false); setShowAddNode(false); setShowAddAnatomy(false) }}>⊞ Regions</button>
          {pendingCount > 0 && (
            <button className="btn-sm pending-btn" onClick={onShowPending} title="Nodes added to canvas">
              ★ Updates <span className="pending-badge">{pendingCount}</span>
            </button>
          )}
          <button
            className={`btn-sm story-btn${storyCount > 0 ? ' story-btn-active' : ''}`}
            onClick={onShowStory}
            title="Story / Present mode"
          >
            ▶ Story{storyCount > 0 ? ` (${storyCount})` : ''}
          </button>
          <button className="btn-sm" onClick={() => { setShowAddCell(v => !v); setShowAddNode(false); setShowAddAnatomy(false) }}>+ Cell</button>
          <button className="btn-sm" onClick={() => { setShowAddNode(v => !v); setShowAddCell(false); setShowAddAnatomy(false) }}>+ Node</button>

          <div className="topbar-sep" />
          <button className="btn-sm" onClick={fitAll}>Fit</button>
          <button className="btn-sm" onClick={() => setView({ scale: Math.min(2.4, view.scale * 1.2) })}>+</button>
          <button className="btn-sm" onClick={() => setView({ scale: Math.max(0.15, view.scale * 0.8) })}>−</button>
          <span className="zoom-label">{Math.round(view.scale * 100)}%</span>

          <div className="topbar-sep" />

          {/* Highlight filter — multi-select dropdown */}
          <div className="highlight-dropdown-wrap" style={{ position: 'relative' }}>
            <button
              className={`btn-sm highlight-toggle${highlightFilter.length > 0 ? ' active' : ''}`}
              onClick={() => {
                const el = document.getElementById('highlight-dropdown')
                if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none'
              }}
              title="Highlight nodes by property"
            >
              {highlightFilter.length > 0 ? `Highlight (${highlightFilter.length})` : 'Highlight…'}
            </button>
            <div id="highlight-dropdown" className="highlight-dropdown" style={{ display: 'none' }}
              onMouseLeave={() => {
                const el = document.getElementById('highlight-dropdown')
                if (el) el.style.display = 'none'
              }}
            >
              {[
                { label: 'Node kind', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'kind') },
                { label: 'Connection type', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'edge_type') },
                { label: 'Connection evidence', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'edge_evidence') },
                { label: 'Localization', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'localization') },
                { label: 'Role', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'canvas_role') },
                { label: 'AD / LOAD', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'riskFactor' || p === 'driver') },
                { label: 'Cell type', options: HIGHLIGHT_OPTIONS.filter(([p]) => p === 'type') },
                ...(hypothesis?.anatomyCompartments?.length ? [{
                  label: 'In anatomy',
                  options: hypothesis.anatomyCompartments.map(a => ['anatomy', a.id, `In ${a.label}`] as [string, string, string])
                }] : []),
              ].map(group => (
                <div key={group.label}>
                  <div className="highlight-group-label">{group.label}</div>
                  {group.options.map(([prop, value, label]) => {
                    const key = `${prop}:${value}`
                    const active = highlightFilter.some(f => f.prop === prop && f.value === value)
                    return (
                      <button
                        key={key}
                        className={`highlight-option${active ? ' active' : ''}`}
                        onClick={() => {
                          if (active) {
                            setHighlightFilter(highlightFilter.filter(f => !(f.prop === prop && f.value === value)))
                          } else {
                            setHighlightFilter([...highlightFilter, { prop, value }])
                          }
                        }}
                      >
                        <span className="highlight-option-check">{active ? '✓' : ''}</span>
                        {label}
                      </button>
                    )
                  })}
                </div>
              ))}
              {highlightFilter.length > 0 && (
                <button className="highlight-clear-all" onClick={() => {
                  setHighlightFilter([])
                  const el = document.getElementById('highlight-dropdown')
                  if (el) el.style.display = 'none'
                }}>✕ Clear all</button>
              )}
            </div>
          </div>

          <div className="topbar-flex" />

          <span className={`save-status ${dirty ? 'unsaved' : 'saved'}`}>{dirty ? '● Unsaved' : '✓ Saved'}</span>
          {onToggleTheme && <button className="btn-sm" onClick={onToggleTheme} title="Toggle light/dark mode">{theme === 'dark' ? '☀️' : '🌙'}</button>}
          <button className={`btn-primary ${dirty ? '' : 'btn-muted'}`} onClick={saveHypothesis}>Save</button>
        </>
      )}
      {!hypothesis && onToggleTheme && (
        <button className="btn-sm" style={{ marginLeft: 'auto' }} onClick={onToggleTheme} title="Toggle light/dark mode">{theme === 'dark' ? '☀️' : '🌙'}</button>
      )}

      {/* Dropdowns */}
      {showAddCell && (
        <div className="topbar-dropdown">
          <select value={cellType} onChange={e => setCellType(e.target.value)}>
            {CELL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input autoFocus placeholder="Cell label…" value={cellLabel} onChange={e => setCellLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleAddCell(); if (e.key === 'Escape') setShowAddCell(false) }} />
          <button onClick={handleAddCell} disabled={!cellLabel.trim()}>Add</button>
          <button onClick={() => setShowAddCell(false)}>Cancel</button>
        </div>
      )}
      {showAddNode && (
        <div className="topbar-dropdown">
          <select value={nodeKind} onChange={e => setNodeKind(e.target.value)}>
            {NODE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input autoFocus placeholder="Node label…" value={nodeLabel} onChange={e => setNodeLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleAddNode(); if (e.key === 'Escape') setShowAddNode(false) }} />
          <button onClick={handleAddNode} disabled={!nodeLabel.trim()}>Add</button>
          <button onClick={() => setShowAddNode(false)}>Cancel</button>
        </div>
      )}
      {showAddAnatomy && (
        <div className="topbar-dropdown">
          <select value={anatomyType} onChange={e => setAnatomyType(e.target.value)}>
            {ANATOMY_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input placeholder="Label (optional)…" value={anatomyLabel} onChange={e => setAnatomyLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleAddAnatomy(); if (e.key === 'Escape') setShowAddAnatomy(false) }} />
          <button onClick={handleAddAnatomy}>Add</button>
          <button onClick={() => setShowAddAnatomy(false)}>Cancel</button>
        </div>
      )}

    </header>
  )
}
