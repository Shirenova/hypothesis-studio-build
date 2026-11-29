import { useState } from 'react'
import { useStore, uid } from '../store'
import type { Node } from '../types'

const CELL_TYPES: [string, string][] = [
  ['b_cell', 'B Cell'],
  ['plasma_cell', 'Plasma Cell'],
  ['cd4_t_cell', 'CD4+ T Cell'],
  ['cd8_t_cell', 'CD8+ T Cell'],
  ['nk_cell', 'NK Cell'],
  ['macrophage', 'Macrophage'],
  ['dendritic_cell', 'Dendritic Cell'],
  ['microglia', 'Microglia'],
  ['neuron', 'Neuron'],
  ['astrocyte', 'Astrocyte'],
  ['endothelial', 'Endothelial Cell'],
  ['other', 'Other'],
]

const NODE_KINDS: [string, string][] = [
  ['receptor', 'Receptor'], ['ligand', 'Ligand'], ['cytokine_chemokine', 'Cytokine / Chemokine'],
  ['antibody', 'Antibody'], ['protein', 'Protein'], ['mechanism', 'Mechanism'],
  ['gene', 'Gene'], ['kinase', 'Kinase'], ['enzyme', 'Enzyme'],
  ['cellular_process', 'Cellular Process'], ['biomarker', 'Biomarker'], ['functional_outcome', 'Outcome'],
  ['observation', 'Observation'],
]

export default function Inspector() {
  const hypothesis = useStore(s => s.hypothesis)
  const selectedId = useStore(s => s.selectedId)
  const selectedEdgeId = useStore(s => s.selectedEdgeId)
  const updateNode = useStore(s => s.updateNode)
  const updateCell = useStore(s => s.updateCell)
  const updateEdge = useStore(s => s.updateEdge)
  const addNode = useStore(s => s.addNode)
  const updateFinding = useStore(s => s.updateFinding)
  const [editingFinding, setEditingFinding] = useState<{ id: string; value: string } | null>(null)
  // Subscribe separately so inspector re-renders when anatomy/cell assignments change
  const anatomyCompartments = useStore(s => s.hypothesis?.anatomyCompartments ?? [])
  const cells = useStore(s => s.hypothesis?.cells ?? [])
  const nodes = useStore(s => s.hypothesis?.nodes ?? [])
  // Force re-render when selected cell/node anatomyId changes
  useStore(s => s.hypothesis?.cells.find(c => c.id === s.selectedId)?.anatomyId)
  useStore(s => s.hypothesis?.nodes.find(n => n.id === s.selectedId)?.anatomyId)

  if (!hypothesis || (!selectedId && !selectedEdgeId)) {
    return (
      <aside className="inspector inspector-empty">
        <p>Click a node, cell or edge to inspect it.</p>
      </aside>
    )
  }

  if (selectedEdgeId) {
    const edge = (hypothesis.edges ?? []).find(e => e.id === selectedEdgeId)
    if (!edge) return null
    const fromNode = nodes.find(n => n.id === edge.from)
    const toNode = nodes.find(n => n.id === edge.to)
    const searchQuery = encodeURIComponent(`${fromNode?.label ?? ''} ${toNode?.label ?? ''}`.trim())
    return (
      <aside className="inspector">
        <h3>Edge</h3>

        {/* From / To with reassign dropdowns */}
        <label>From
          <select value={edge.from} onChange={e => updateEdge(edge.id, { from: e.target.value })}>
            {nodes.map(n => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
        </label>
        <label>To
          <select value={edge.to} onChange={e => updateEdge(edge.id, { to: e.target.value })}>
            {nodes.map(n => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
        </label>

        {/* Reverse direction */}
        <button className="btn-organelle" style={{ marginTop: 2 }}
          onClick={() => updateEdge(edge.id, { from: edge.to, to: edge.from })}>
          ⇄ Reverse direction
        </button>

        {/* Biological relationship */}
        <label>Biological relationship
          <select value={edge.type} onChange={e => updateEdge(edge.id, { type: e.target.value })}>
            <option value="activate">activates / increases</option>
            <option value="inhibit">inhibits / decreases</option>
            <option value="phosphorylation">phosphorylates</option>
            <option value="unknown">unspecified mechanism</option>
          </select>
        </label>

        <label>Label <input value={edge.label ?? ''} onChange={e => updateEdge(edge.id, { label: e.target.value })} /></label>

        {/* Evidence status */}
        <label>Evidence status
          <select value={edge.evidenceStatus ?? 'proposed'} onChange={e => updateEdge(edge.id, { evidenceStatus: e.target.value })}>
            <option value="proposed">Proposed</option>
            <option value="supported">Supported</option>
            <option value="strong">Strong</option>
            <option value="disputed">Disputed</option>
          </select>
        </label>

        {/* Confidence */}
        <label>Confidence
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="range" min={0} max={100} value={edge.confidence ?? 50}
              onChange={e => updateEdge(edge.id, { confidence: +e.target.value })}
              style={{ flex: 1 }} />
            <span style={{ minWidth: 32, fontSize: 11, color: '#9aa8c8' }}>{edge.confidence ?? 50}%</span>
          </div>
        </label>

        {/* Assessed by */}
        <label>Assessed by
          <input
            placeholder="Name or initials…"
            value={(edge as any).assessedBy ?? ''}
            onChange={e => updateEdge(edge.id, { assessedBy: e.target.value } as any)}
          />
        </label>

        {/* Watch in literature */}
        {fromNode && toNode && (
          <a
            href={`https://pubmed.ncbi.nlm.nih.gov/?term=${searchQuery}`}
            target="_blank" rel="noopener noreferrer"
            className="edge-literature-btn"
          >
            🔍 Watch in literature
          </a>
        )}
      </aside>
    )
  }

  const node = nodes.find(n => n.id === selectedId)
  if (node) {
    const nodeAnatomy = anatomyCompartments.find(a => a.id === node.anatomyId)
    const nodeCell = cells.find(c => c.id === node.cellId)

    // Find linked findings — by evidenceLinks array or by label match in finding statements
    const allFindings = hypothesis.findings ?? []
    const allSources = hypothesis.sources ?? []
    const linkedFindingIds = new Set<string>(node.evidenceLinks ?? [])
    // Find findings that mention this node's label
    const nodeLabelLower = node.label.toLowerCase()
    const labelWords = nodeLabelLower.split(/[\s\+\/\(\)α-]+/).filter(w => w.length >= 4)
    allFindings.forEach(f => {
      const stmt = f.statement?.toLowerCase() ?? ''
      // Only match if label is specific (3+ chars) AND all significant words are present
      if (nodeLabelLower.length >= 4 && stmt.includes(nodeLabelLower)) {
        linkedFindingIds.add(f.finding_id)
      } else if (labelWords.length >= 3 && labelWords.every(w => stmt.includes(w))) {
        linkedFindingIds.add(f.finding_id)
      }
    })
    // Also get findings from matching proposals (most reliable)
    const matchingProposals = (hypothesis.pendingUpdates ?? []).filter(u => u.proposal?.label === node.label)
    matchingProposals.forEach(u => (u.finding_ids ?? []).forEach((id: string) => linkedFindingIds.add(id)))
    // Deduplicate by statement text, keep highest confidence per unique statement
    const seenStatements = new Map<string, typeof allFindings[0]>()
    allFindings.filter(f => linkedFindingIds.has(f.finding_id)).forEach(f => {
      const key = f.statement?.trim().toLowerCase().slice(0, 80) ?? f.finding_id
      const existing = seenStatements.get(key)
      if (!existing || (f.confidence ?? 0) > (existing.confidence ?? 0)) {
        seenStatements.set(key, f)
      }
    })
    const linkedFindings = [...seenStatements.values()]
      .sort((a, b) => (b.confidence ?? 50) - (a.confidence ?? 50))
      .slice(0, 10)
    // Get unique sources for these findings
    const sourceIds = [...new Set(linkedFindings.map(f => f.source_id).filter(Boolean))]
    const linkedSources = sourceIds.map(sid => allSources.find(s => s.source_id === sid)).filter(Boolean)

    const displayFindings = linkedFindings

    return (
      <aside className="inspector" style={{ width: 280 }}>
        <h3>Node</h3>
        <label>Label <input value={node.label} onChange={e => updateNode(node.id, { label: e.target.value })} /></label>
        <label>Kind
          <select value={node.kind} onChange={e => updateNode(node.id, { kind: e.target.value })}>
            {NODE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>Localization
          <select value={node.localization ?? 'extracellular'} onChange={e => updateNode(node.id, { localization: e.target.value })}>
            {['extracellular','cell_membrane','cytoplasm','nucleus','intracellular','systemic'].map(l => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label>Tissue
          <select value={node.anatomyId ?? ''} onChange={e => updateNode(node.id, { anatomyId: e.target.value })}>
            <option value="">— none —</option>
            {anatomyCompartments.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label>Cell
          <select value={node.cellId ?? ''} onChange={e => updateNode(node.id, { cellId: e.target.value || undefined })}>
            <option value="">— none —</option>
            {cells.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label>Notes <textarea value={node.notes ?? ''} onChange={e => updateNode(node.id, { notes: e.target.value })} /></label>

        {/* Evidence section */}
        {displayFindings.length > 0 && (
          <div className="node-evidence-section">
            <div className="node-evidence-header">Evidence ({displayFindings.length} finding{displayFindings.length !== 1 ? 's' : ''})</div>
            {displayFindings.map(f => {
              const src = allSources.find(s => s.source_id === f.source_id)
              return (
                <div key={f.finding_id} className="node-finding">
                  {editingFinding?.id === f.finding_id ? (
                    <textarea
                      autoFocus
                      value={editingFinding.value}
                      onChange={e => setEditingFinding({ id: f.finding_id, value: e.target.value })}
                      onBlur={() => {
                        updateFinding(f.finding_id, { statement: editingFinding.value })
                        setEditingFinding(null)
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Escape') setEditingFinding(null)
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          updateFinding(f.finding_id, { statement: editingFinding.value })
                          setEditingFinding(null)
                        }
                      }}
                      style={{
                        width: '100%', fontSize: 11, lineHeight: 1.55,
                        background: 'rgba(74,108,247,.08)', border: '1px solid rgba(74,108,247,.4)',
                        borderRadius: 4, color: 'var(--text-secondary)', padding: '4px 6px',
                        outline: 'none', resize: 'vertical', minHeight: 70,
                        fontFamily: 'inherit',
                      }}
                    />
                  ) : (
                    <div
                      className="node-finding-statement"
                      style={{ cursor: 'text' }}
                      onDoubleClick={() => setEditingFinding({ id: f.finding_id, value: f.statement ?? '' })}
                    >{f.statement}</div>
                  )}
                  <div className="node-finding-meta">
                    {f.evidence_type && <span className="node-finding-tag">{f.evidence_type}</span>}
                    <span className="node-finding-conf-label">{f.confidence ?? 50}%</span>
                  </div>
                  <input
                    type="range" min={0} max={100} value={f.confidence ?? 50}
                    className="node-finding-slider"
                    onChange={e => updateFinding(f.finding_id, { confidence: +e.target.value })}
                  />
                  {src && !src.citation?.startsWith('Synthesized') && (
                    <div className="node-finding-source">
                      {src.citation && (
                        <span className="node-finding-source-title">
                            {/* Clean citation: strip trailing spaces, parens, dots */}
                          {src.citation.replace(/[\s\.\(]+$/, '').trim()}
                        </span>
                      )}
                      {src.doi
                        ? <a href={`https://doi.org/${src.doi}`} target="_blank" rel="noopener noreferrer" className="node-finding-doi"> · DOI ↗</a>
                        : <span className="node-finding-source-year"> · no DOI</span>
                      }
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

      </aside>
    )
  }

  const cell = cells.find(c => c.id === selectedId)
  if (cell) {
    const cellAnatomy = anatomyCompartments.find(a => a.id === cell.anatomyId) ?? null
    const addOrganelle = (kind: string, label: string) => {
      const node: Node = {
        id: uid('n'), label, kind,
        x: cell.x + 20 + Math.random() * 60,
        y: cell.y + 50 + Math.random() * 40,
        localization: 'intracellular', process_scope: 'intracellular', canvas_role: 'mechanistic',
        cellId: cell.id, anatomyId: cell.anatomyId,
      }
      addNode(node)
    }

    return (
      <aside className="inspector">
        <h3>Cell</h3>
        <label>Label <input value={cell.label} onChange={e => updateCell(cell.id, { label: e.target.value })} /></label>
        <label>Type
          <select value={cell.type ?? 'other'} onChange={e => updateCell(cell.id, { type: e.target.value })}>
            {CELL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>Color <input type="color" value={cell.color} onChange={e => updateCell(cell.id, { color: e.target.value })} /></label>
        <label>Tissue
          <select
            value={cell.anatomyId ?? ''}
            onChange={e => updateCell(cell.id, { anatomyId: e.target.value })}
          >
            <option value="">— none —</option>
            {anatomyCompartments.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label>Notes <textarea value={cell.notes ?? ''} onChange={e => updateCell(cell.id, { notes: e.target.value })} /></label>
        <div className="inspector-organelles">
          <button className="btn-organelle" onClick={() => addOrganelle('endosome', 'Endosome')}>⊕ Add endosome</button>
          <button className="btn-organelle" onClick={() => addOrganelle('mitochondrion', 'Mitochondrion')}>⊖ Add mitochondrion</button>
          <button className="btn-organelle" onClick={() => addOrganelle('nucleus', 'Nucleus')}>○ Add nucleus</button>
        </div>
      </aside>
    )
  }

  return null
}
