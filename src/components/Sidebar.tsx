import { useState, useRef } from 'react'
import { useStore } from '../store'

export default function Sidebar() {
  const hypotheses = useStore(s => s.hypotheses)
  const activeId = useStore(s => s.activeId)
  const unlockedIds = useStore(s => s.unlockedIds)
  const loadHypothesis = useStore(s => s.loadHypothesis)
  const deleteHypothesis = useStore(s => s.deleteHypothesis)
  const renameHypothesis = useStore(s => s.renameHypothesis)
  const setPassword = useStore(s => s.setPassword)
  const createHypothesis = useStore(s => s.createHypothesis)
  const loadHypotheses = useStore(s => s.loadHypotheses)
  const unlock = useStore(s => s.unlock)

  const [newTitle, setNewTitle] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [unlockId, setUnlockId] = useState<string | null>(null)
  const [unlockPw, setUnlockPw] = useState('')
  const [pwError, setPwError] = useState('')
  const [importMsg, setImportMsg] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [lockId, setLockId] = useState<string | null>(null)
  const [lockIsProtected, setLockIsProtected] = useState(false)
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwSetError, setPwSetError] = useState('')

  const hypoFileRef = useRef<HTMLInputElement>(null)
  const bundleFileRef = useRef<HTMLInputElement>(null)

  const openLock = (e: React.MouseEvent, id: string, isProtected: boolean) => {
    e.stopPropagation()
    setLockId(id)
    setLockIsProtected(isProtected)
    setNewPw('')
    setConfirmPw('')
    setPwSetError('')
  }

  const handleSetPassword = async () => {
    if (!lockId) return
    if (newPw !== confirmPw) { setPwSetError('Passwords do not match'); return }
    if (newPw.length < 4) { setPwSetError('Password must be at least 4 characters'); return }
    await setPassword(lockId, newPw)
    setLockId(null)
  }

  const handleRemovePassword = async () => {
    if (!lockId) return
    await setPassword(lockId, null)
    setLockId(null)
  }

  const startRename = (e: React.MouseEvent, id: string, currentTitle: string) => {
    e.stopPropagation()
    setRenamingId(id)
    setRenameTitle(currentTitle)
  }

  const commitRename = async (id: string) => {
    if (renameTitle.trim() && renameTitle.trim() !== hypotheses.find(h => h.id === id)?.title) {
      await renameHypothesis(id, renameTitle.trim())
    }
    setRenamingId(null)
    setRenameTitle('')
  }

  const handleCreate = async () => {
    if (!newTitle.trim()) return
    await createHypothesis(newTitle.trim())
    setNewTitle('')
    setShowNew(false)
  }

  const handleSelect = async (id: string, isProtected: boolean) => {
    if (isProtected && !unlockedIds.has(id)) { setUnlockId(id); return }
    await loadHypothesis(id)
  }

  const handleUnlock = async () => {
    if (!unlockId) return
    const ok = await unlock(unlockId, unlockPw)
    if (ok) {
      await loadHypothesis(unlockId)
      setUnlockId(null); setUnlockPw(''); setPwError('')
    } else { setPwError('Wrong password') }
  }

  const handleImportHypothesis = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return; e.target.value = ''
    try {
      const data = JSON.parse(await file.text())
      const h = data.hypothesis ?? data
      if (!h.id || !h.title) { setImportMsg('Invalid file — missing id or title'); setTimeout(() => setImportMsg(''), 4000); return }
      const payload = data.hypothesis ? data : { format: 'hypothesis-studio-hypothesis', schemaVersion: 1, hypothesis: h }
      const res = await fetch(`/api/hypotheses/${h.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (res.ok) { await loadHypotheses(); await loadHypothesis(h.id); setImportMsg(`Imported: ${h.title}`) }
      else setImportMsg('Import failed')
    } catch { setImportMsg('Could not parse file') }
    setTimeout(() => setImportMsg(''), 4000)
  }

  const handleImportBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return; e.target.value = ''
    if (!activeId) { setImportMsg('Open a hypothesis first'); setTimeout(() => setImportMsg(''), 4000); return }
    try {
      const data = JSON.parse(await file.text())
      const res = await fetch(`/api/hypotheses/${activeId}/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      const result = await res.json()
      if (result.ok) { setImportMsg(`Imported ${result.sources} sources, ${result.findings} findings`); await loadHypothesis(activeId) }
      else setImportMsg('Bundle import failed')
    } catch { setImportMsg('Could not parse bundle') }
    setTimeout(() => setImportMsg(''), 5000)
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2>Hypotheses</h2>
        <button className="btn-icon" onClick={() => setShowNew(v => !v)} title="New hypothesis">+</button>
      </div>

      {showNew && (
        <div className="new-hypo-form">
          <input autoFocus placeholder="Hypothesis title…" value={newTitle}
            onChange={e => setNewTitle(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setShowNew(false) }} />
          <button onClick={handleCreate} disabled={!newTitle.trim()}>Create</button>
        </div>
      )}

      <div className="hypo-list">
        {hypotheses.map(h => (
          <div key={h.id} className={`hypo-card ${activeId === h.id ? 'active' : ''}`}
            onClick={() => renamingId !== h.id && handleSelect(h.id, h.protected)}>
            {renamingId === h.id ? (
              <input
                className="hypo-rename-input"
                autoFocus
                value={renameTitle}
                onChange={e => setRenameTitle(e.target.value)}
                onBlur={() => commitRename(h.id)}
                onKeyDown={e => {
                  e.stopPropagation()
                  if (e.key === 'Enter') commitRename(h.id)
                  if (e.key === 'Escape') { setRenamingId(null); setRenameTitle('') }
                }}
                onClick={e => e.stopPropagation()}
              />
            ) : (
              <>
                <div className="hypo-card-title" onDoubleClick={e => startRename(e, h.id, h.title)}>
                  {h.protected && !unlockedIds.has(h.id) ? '🔒 ' : ''}{h.title}
                </div>
                <div className="hypo-card-meta">{h.stage} · {h.confidence}% confidence</div>
                <div className="hypo-card-actions">
                  <button className="hypo-rename" title="Rename" onPointerDown={e => e.stopPropagation()}
                    onClick={e => startRename(e, h.id, h.title)}>✏</button>
                  <button className="hypo-lock-btn" title={h.protected ? 'Change / remove password' : 'Set password'}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => openLock(e, h.id, h.protected)}>
                    {h.protected ? '🔒' : '🔓'}
                  </button>
                  <button className="hypo-delete" onPointerDown={e => e.stopPropagation()}
                    onClick={e => { e.stopPropagation(); deleteHypothesis(h.id) }}>×</button>
                </div>
              </>
            )}
          </div>
        ))}
        {hypotheses.length === 0 && <div className="sidebar-empty">No hypotheses yet. Create one above.</div>}
      </div>

      {/* Import section */}
      <div className="sidebar-import">
        <input ref={hypoFileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportHypothesis} />
        <input ref={bundleFileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportBundle} />
        <button className="sidebar-import-btn" onClick={() => hypoFileRef.current?.click()}>↑ Import hypothesis</button>
        <button className={`sidebar-import-btn ${!activeId ? 'sidebar-import-disabled' : ''}`}
          onClick={() => activeId && bundleFileRef.current?.click()}
          title={activeId ? 'Import source digest bundle into active hypothesis' : 'Open a hypothesis first'}>
          ↑ Import findings bundle
        </button>
        <button
          className={`sidebar-import-btn sidebar-download-btn ${!activeId ? 'sidebar-import-disabled' : ''}`}
          title={activeId ? 'Download active hypothesis as JSON' : 'Open a hypothesis first'}
          onClick={async () => {
            if (!activeId) return
            const res = await fetch(`/api/hypotheses/${activeId}`)
            const data = await res.json()
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `hypothesis_${(data.hypothesis?.title ?? activeId).replace(/[^a-z0-9]/gi, '_')}.json`
            a.click()
            URL.revokeObjectURL(url)
          }}
        >↓ Download hypothesis</button>
        {importMsg && <div className="sidebar-import-msg">{importMsg}</div>}
      </div>

      {unlockId && (
        <div className="modal-overlay" onClick={() => { setUnlockId(null); setUnlockPw(''); setPwError('') }}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h3>Unlock hypothesis</h3>
            <p>{hypotheses.find(h => h.id === unlockId)?.title}</p>
            <input type="password" autoFocus placeholder="Password…" value={unlockPw}
              onChange={e => setUnlockPw(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleUnlock() }} />
            {pwError && <div className="error-msg">{pwError}</div>}
            <div className="modal-actions">
              <button onClick={() => { setUnlockId(null); setUnlockPw(''); setPwError('') }}>Cancel</button>
              <button className="btn-primary" onClick={handleUnlock}>Unlock</button>
            </div>
          </div>
        </div>
      )}

      {lockId && (
        <div className="modal-overlay" onClick={() => setLockId(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h3>{lockIsProtected ? '🔒 Change password' : '🔓 Set password'}</h3>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
              {hypotheses.find(h => h.id === lockId)?.title}
            </p>
            <input
              type="password" autoFocus
              placeholder="New password…"
              value={newPw}
              onChange={e => { setNewPw(e.target.value); setPwSetError('') }}
              onKeyDown={e => { if (e.key === 'Enter') handleSetPassword() }}
            />
            <input
              type="password"
              placeholder="Confirm password…"
              value={confirmPw}
              onChange={e => { setConfirmPw(e.target.value); setPwSetError('') }}
              onKeyDown={e => { if (e.key === 'Enter') handleSetPassword() }}
              style={{ marginTop: 6 }}
            />
            {pwSetError && <div className="error-msg">{pwSetError}</div>}
            <div className="modal-actions">
              <button onClick={() => setLockId(null)}>Cancel</button>
              {lockIsProtected && (
                <button style={{ color: '#E14E61', borderColor: 'rgba(225,78,97,.4)', background: 'transparent', border: '1px solid', borderRadius: 7, padding: '5px 12px', cursor: 'pointer' }}
                  onClick={handleRemovePassword}>
                  Remove password
                </button>
              )}
              <button className="btn-primary" onClick={handleSetPassword}>
                {lockIsProtected ? 'Change' : 'Set password'}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
