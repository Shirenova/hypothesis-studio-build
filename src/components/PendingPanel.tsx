import { useStore } from '../store'
// PendingPanel — shows all pending add_node proposals (on canvas or new)

const NODE_KIND_LABEL: Record<string, string> = {
  receptor: 'Receptor', ligand: 'Ligand', cytokine_chemokine: 'Cytokine/Chemokine',
  antibody: 'Antibody', protein: 'Protein', mechanism: 'Mechanism',
  gene: 'Gene', kinase: 'Kinase', enzyme: 'Enzyme',
  cellular_process: 'Cellular Process', biomarker: 'Biomarker',
  functional_outcome: 'Outcome', observation: 'Observation',
}

interface Props { onClose: () => void }

export default function PendingPanel({ onClose }: Props) {
  const hypothesis = useStore(s => s.hypothesis)
  const setView = useStore(s => s.setView)
  const setSelected = useStore(s => s.setSelected)

  if (!hypothesis) return null

  const nodeLabels = new Set(hypothesis.nodes.map(n => n.label))
  const nodesByLabel = Object.fromEntries(hypothesis.nodes.map(n => [n.label, n]))

  // Show all pending proposals regardless of whether node is on canvas yet
  const updates = (hypothesis.pendingUpdates ?? []).filter(u =>
    u.action === 'add_node' &&
    u.status === 'pending'
  )

  const centerOn = (label: string) => {
    const node = nodesByLabel[label]
    if (!node) return
    const canvasEl = document.querySelector('.canvas') as HTMLElement | null
    const w = canvasEl?.clientWidth ?? 1200
    const h = canvasEl?.clientHeight ?? 800
    const scale = 1.4
    setView({ scale, x: w / 2 - node.x * scale, y: h / 2 - node.y * scale })
    setSelected(node.id)
  }

  const dismissUpdate = (proposalId: string) => {
    useStore.setState(s => ({
      dirty: true,
      hypothesis: s.hypothesis ? {
        ...s.hypothesis,
        pendingUpdates: (s.hypothesis.pendingUpdates ?? []).map(u =>
          u.proposal_id === proposalId ? { ...u, status: 'rejected' } : u
        )
      } : s.hypothesis
    }))
  }

  return (
    <div className="pending-panel">
      <div className="pending-panel-header">
        <h2>Updates <span className="pending-count">{updates.length}</span></h2>
        <button className="pending-close" onClick={onClose}>✕</button>
      </div>

      {updates.length === 0 ? (
        <div className="pending-empty">
          No nodes yet. Import a findings bundle to get suggestions.
        </div>
      ) : (
        <div className="pending-list">
          {updates.map(u => {
            const p = u.proposal ?? {}
            const findingCount = (u.finding_ids ?? []).length
            return (
              <div
                key={u.proposal_id}
                className="pending-row"
                style={{ cursor: nodeLabels.has(p.label ?? '') ? 'pointer' : 'default' }}
                onClick={() => centerOn(p.label ?? '')}
              >
                <div className="pending-row-info">
                  <div className="pending-row-label">{p.label ?? '(unnamed)'}</div>
                  <div className="pending-row-meta">
                    {NODE_KIND_LABEL[p.kind ?? ''] ?? p.kind ?? 'unknown'}
                    {findingCount > 0 && (
                      <span className="pending-findings">
                        {findingCount} finding{findingCount !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  {p.notes && <div className="pending-row-notes">{p.notes}</div>}
                </div>
                <div className="pending-row-actions">
                  <button
                    className="pending-reject"
                    title="Dismiss from updates"
                    onClick={e => { e.stopPropagation(); dismissUpdate(u.proposal_id!) }}
                  >✕</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
