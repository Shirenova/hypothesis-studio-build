import { useState } from 'react'

interface Props {
  onComplete: (dataDir: string) => void
}

export default function SetupScreen({ onComplete }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pickFolder = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/setup/pick-folder', { method: 'POST' })
      const data = await res.json()
      if (data.ok) {
        onComplete(data.dataDir)
      } else {
        setError(data.error ?? 'No folder selected')
      }
    } catch (e) {
      setError('Could not open folder picker')
    } finally {
      setLoading(false)
    }
  }

  const useDefault = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/setup/use-default', { method: 'POST' })
      const data = await res.json()
      if (data.ok) {
        onComplete(data.dataDir)
      } else {
        setError(data.error ?? 'Failed')
      }
    } catch (e) {
      setError('Failed to set default folder')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'var(--bg, #1a2035)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999,
    }}>
      <div style={{
        background: 'var(--bg-panel, #1e2640)',
        border: '1px solid rgba(160,176,255,0.15)',
        borderRadius: 20,
        padding: '48px 48px 40px',
        maxWidth: 480,
        width: '90vw',
        textAlign: 'center',
        boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
      }}>
        {/* Logo */}
        <div style={{ marginBottom: 24 }}>
          <span style={{ fontSize: 36 }}>🧬</span>
        </div>

        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary, #eef2ff)', marginBottom: 8 }}>
          Welcome to Hypothesis Studio
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-secondary, #c0cce8)', marginBottom: 32, lineHeight: 1.6 }}>
          Choose where to store your hypothesis files.<br/>
          You can change this later from Settings.
        </div>

        <button
          onClick={pickFolder}
          disabled={loading}
          style={{
            display: 'block', width: '100%',
            padding: '14px 20px',
            background: 'rgba(160,176,255,0.12)',
            border: '1px solid rgba(160,176,255,0.3)',
            borderRadius: 12,
            color: '#a0b0ff',
            fontSize: 15, fontWeight: 600,
            cursor: loading ? 'wait' : 'pointer',
            marginBottom: 12,
            transition: 'background .15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(160,176,255,0.2)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(160,176,255,0.12)')}
        >
          📁 Choose a folder…
        </button>

        <button
          onClick={useDefault}
          disabled={loading}
          style={{
            display: 'block', width: '100%',
            padding: '12px 20px',
            background: 'transparent',
            border: '1px solid rgba(160,176,255,0.12)',
            borderRadius: 12,
            color: 'var(--text-muted, #8898bb)',
            fontSize: 13,
            cursor: loading ? 'wait' : 'pointer',
            transition: 'color .15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-secondary, #c0cce8)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted, #8898bb)')}
        >
          Use default (~/Documents/HypothesisStudio)
        </button>

        {error && (
          <div style={{ marginTop: 16, color: '#f87171', fontSize: 13 }}>
            {error}
          </div>
        )}

        {loading && (
          <div style={{ marginTop: 16, color: 'var(--text-muted, #8898bb)', fontSize: 13 }}>
            Opening folder picker…
          </div>
        )}
      </div>
    </div>
  )
}
