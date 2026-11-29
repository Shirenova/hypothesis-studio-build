import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store'
import type { NarrativeSection } from '../types'

interface Props {
  onClose: () => void
  onPresent: () => void
}

const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18]
const DEFAULT_FONT_IDX = 2  // 12px

function patchSection(secId: string, patch: Partial<NarrativeSection>) {
  const { hypothesis } = useStore.getState()
  if (!hypothesis?.story) return
  const sections = hypothesis.story.sections.map((s: NarrativeSection) =>
    s.id === secId ? { ...s, ...patch } : s
  )
  useStore.setState({
    hypothesis: { ...hypothesis, story: { ...hypothesis.story, sections } },
    dirty: true,
  })
}

export default function StoryPanel({ onClose }: Props) {
  const hypothesis = useStore(s => s.hypothesis)
  const setView = useStore(s => s.setView)
  const setFocusedIds = useStore(s => s.setFocusedIds)

  const narrative = hypothesis?.story
  const hasNarrative = !!narrative?.sections?.length

  const [activeSection, setActiveSection] = useState<string | null>(null)
  const [fontIdx, setFontIdx] = useState(DEFAULT_FONT_IDX)
  const [editing, setEditing] = useState<{ secId: string; field: 'title' | 'text' } | null>(null)
  const [editValue, setEditValue] = useState('')
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const editInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)

  useEffect(() => {
    return () => { setFocusedIds([]) }
  }, [])

  useEffect(() => {
    if (editing) setTimeout(() => editInputRef.current?.focus(), 0)
  }, [editing])

  if (!hypothesis) return null

  const fontSize = FONT_SIZES[fontIdx]
  const titleSize = Math.round(fontSize * 1.04 * 10) / 10

  const scrollToCenter = (id: string) => {
    const container = scrollRef.current
    const el = sectionRefs.current[id]
    if (!container || !el) return
    const containerH = container.clientHeight
    const elTop = el.offsetTop
    const elH = el.offsetHeight
    container.scrollTo({ top: elTop - containerH / 2 + elH / 2, behavior: 'smooth' })
  }

  const getZoomCenter = (nodeIds: string[], fallbackCx: number, fallbackCy: number) => {
    const nodes = hypothesis.nodes.filter(n => nodeIds.includes(n.id))
    if (nodes.length === 0) return { cx: fallbackCx, cy: fallbackCy }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    nodes.forEach(n => {
      const el = document.querySelector(`[data-id="${n.id}"]`) as HTMLElement | null
      const nw = el?.offsetWidth ?? 130, nh = el?.offsetHeight ?? 52
      minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x + nw)
      minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y + nh)
    })
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 }
  }

  const activateSection = (sec: NarrativeSection) => {
    setActiveSection(sec.id)
    scrollToCenter(sec.id)
    if (sec.highlightAll || sec.nodeIds.length === 0) {
      setFocusedIds([])
    } else {
      setFocusedIds(sec.nodeIds)
    }
    if (sec.zoom) {
      const canvasEl = document.querySelector('.canvas') as HTMLElement | null
      if (!canvasEl) return
      const rect = canvasEl.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      const s = sec.zoom.scale
      const { cx, cy } = sec.nodeIds.length > 0
        ? getZoomCenter(sec.nodeIds, sec.zoom.cx, sec.zoom.cy)
        : { cx: sec.zoom.cx, cy: sec.zoom.cy }
      setView({ scale: s, x: w / 2 - cx * s, y: h / 2 - cy * s })
    }
  }

  const startEdit = (e: React.MouseEvent, secId: string, field: 'title' | 'text', value: string) => {
    e.stopPropagation()
    setEditing({ secId, field })
    setEditValue(value)
  }

  const commitEdit = () => {
    if (!editing) return
    patchSection(editing.secId, { [editing.field]: editValue })
    setEditing(null)
  }

  const cancelEdit = () => setEditing(null)

  const handleDownload = () => {
    if (!narrative) return
    const lines: string[] = []
    lines.push(`# ${narrative.title}`)
    if (narrative.subtitle) lines.push(`*${narrative.subtitle}*`)
    lines.push('')
    narrative.sections.forEach((sec: NarrativeSection, i: number) => {
      lines.push(`## ${i + 1}. ${sec.title}`)
      lines.push('')
      lines.push(sec.text)
      lines.push('')
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${hypothesis.title.replace(/\s+/g, '_')}_story.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="story-panel">
      <div className="story-panel-header">
        <div style={{ display: 'flex', gap: 5, alignItems: 'center', flex: 1 }}>
          {hasNarrative && (
            <>
              <button
                className="btn-sm"
                style={{ color: '#94a3b8', borderColor: 'rgba(148,163,184,.3)', padding: '2px 6px', fontSize: 11 }}
                title="Decrease font size"
                disabled={fontIdx === 0}
                onClick={() => setFontIdx(i => Math.max(0, i - 1))}
              >A−</button>
              <button
                className="btn-sm"
                style={{ color: '#94a3b8', borderColor: 'rgba(148,163,184,.3)', padding: '2px 6px', fontSize: 13 }}
                title="Increase font size"
                disabled={fontIdx === FONT_SIZES.length - 1}
                onClick={() => setFontIdx(i => Math.min(FONT_SIZES.length - 1, i + 1))}
              >A+</button>
              <button
                className="btn-sm"
                style={{ color: '#a78bfa', borderColor: 'rgba(167,139,250,.4)', padding: '2px 7px' }}
                title="Download story as Markdown"
                onClick={handleDownload}
              >↓ Download</button>
            </>
          )}
          <label className="btn-sm" style={{ color: '#6ee7b7', borderColor: 'rgba(110,231,183,.4)', cursor: 'pointer', padding: '2px 7px' }}
            title="Upload a story JSON file">
            ↑ Story
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={e => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = ev => {
                  try {
                    const data = JSON.parse(ev.target?.result as string)
                    const storyData = data?.story ?? data?.hypothesis?.story
                    if (!storyData?.sections?.length) {
                      alert('No story found in this JSON file.')
                      return
                    }
                    const { hypothesis: h } = useStore.getState()
                    if (!h) return
                    useStore.setState({ hypothesis: { ...h, story: storyData, storyEnabled: true }, dirty: true })
                  } catch {
                    alert('Could not read JSON file.')
                  }
                }
                reader.readAsText(file)
                e.target.value = ''
              }}
            />
          </label>
          <button className="pending-close" onClick={onClose} style={{ marginLeft: 'auto' }}>✕</button>
        </div>
      </div>

      {!hasNarrative && (
        <div className="narrative-howto">
          <div className="narrative-howto-icon">📖</div>
          <div className="narrative-howto-title">Generate a narrative story</div>
          <ol className="narrative-howto-steps">
            <li>Download this hypothesis using <strong>↓ Download</strong> in the sidebar</li>
            <li>Go to <strong>claude.ai</strong>, upload the JSON and write:<br/>
              <span className="narrative-howto-prompt">"Write a narrative story for this Hypothesis Studio hypothesis"</span>
            </li>
            <li>Claude returns a <strong>story_*.json</strong> file — upload it below</li>
          </ol>
          <label className="narrative-upload-btn">
            ↑ Upload story JSON
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={e => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = ev => {
                  try {
                    const data = JSON.parse(ev.target?.result as string)
                    const storyData = data?.story ?? data?.hypothesis?.story
                    if (!storyData?.sections?.length) {
                      alert('No story found in this JSON file.')
                      return
                    }
                    const { hypothesis: h } = useStore.getState()
                    if (!h) return
                    useStore.setState({ hypothesis: { ...h, story: storyData, storyEnabled: true }, dirty: true })
                  } catch {
                    alert('Could not read JSON file.')
                  }
                }
                reader.readAsText(file)
                e.target.value = ''
              }}
            />
          </label>
        </div>
      )}

      {hasNarrative && narrative && (
        <div className="narrative-scroll" ref={scrollRef}>
          <div className="narrative-header">
            <div className="narrative-title">{narrative.title}</div>
            {narrative.subtitle && <div className="narrative-subtitle">{narrative.subtitle}</div>}
          </div>

          <div className="narrative-nav">
            {narrative.sections.map((sec: NarrativeSection, i: number) => (
              <button
                key={sec.id}
                className={`narrative-nav-pill${activeSection === sec.id ? ' active' : ''}`}
                onClick={() => activateSection(sec)}
                title={sec.title}
              >{i + 1}</button>
            ))}
          </div>

          {narrative.sections.map((sec: NarrativeSection, i: number) => {
            const isEditingTitle = editing?.secId === sec.id && editing.field === 'title'
            const isEditingText  = editing?.secId === sec.id && editing.field === 'text'
            return (
              <div
                key={sec.id}
                data-sid={sec.id}
                ref={el => { sectionRefs.current[sec.id] = el }}
                className={`narrative-section${activeSection === sec.id ? ' active' : ''}`}
                onClick={() => { if (!editing) activateSection(sec) }}
              >
                <div className="narrative-section-num">{i + 1}</div>
                <div className="narrative-section-body">

                  {isEditingTitle ? (
                    <input
                      ref={el => { editInputRef.current = el }}
                      value={editValue}
                      onChange={e => setEditValue(e.target.value)}
                      onBlur={commitEdit}
                      onKeyDown={e => {
                        if (e.key === 'Enter') { e.preventDefault(); commitEdit() }
                        if (e.key === 'Escape') cancelEdit()
                      }}
                      style={{
                        width: '100%', fontSize: titleSize, fontWeight: 700,
                        background: 'rgba(74,108,247,.1)', border: '1px solid rgba(74,108,247,.4)',
                        borderRadius: 4, color: 'var(--text-primary)', padding: '2px 4px',
                        marginBottom: 6, outline: 'none',
                      }}
                    />
                  ) : (
                    <div
                      className="narrative-section-title"
                      style={{ fontSize: titleSize, cursor: 'text' }}
                      title="Double-click to edit"
                      onDoubleClick={e => startEdit(e, sec.id, 'title', sec.title)}
                    >{sec.title}</div>
                  )}

                  {isEditingText ? (
                    <textarea
                      ref={el => { editInputRef.current = el }}
                      value={editValue}
                      onChange={e => setEditValue(e.target.value)}
                      onBlur={commitEdit}
                      onKeyDown={e => {
                        if (e.key === 'Escape') cancelEdit()
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit() }
                      }}
                      style={{
                        width: '100%', fontSize, lineHeight: 1.65,
                        background: 'rgba(74,108,247,.08)', border: '1px solid rgba(74,108,247,.4)',
                        borderRadius: 4, color: 'var(--text-secondary)', padding: '4px 6px',
                        outline: 'none', resize: 'vertical', minHeight: 80,
                        fontFamily: 'inherit', whiteSpace: 'pre-wrap',
                      }}
                    />
                  ) : (
                    <div
                      className="narrative-section-text"
                      style={{ fontSize, cursor: 'text' }}
                      title="Double-click to edit"
                      onDoubleClick={e => startEdit(e, sec.id, 'text', sec.text)}
                    >{sec.text}</div>
                  )}

                </div>
              </div>
            )
          })}

          <div style={{ height: 60 }} />
        </div>
      )}
    </div>
  )
}
