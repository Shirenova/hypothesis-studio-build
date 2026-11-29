import { useEffect, useCallback } from 'react'
import { useStore } from '../store'

interface Props {
  onClose: () => void
}

export default function PresentMode({ onClose }: Props) {
  const story = useStore(s => s.story)
  const presentIndex = useStore(s => s.presentIndex)
  const setPresentIndex = useStore(s => s.setPresentIndex)
  const applySlide = useStore(s => s.applySlide)
  const hypothesis = useStore(s => s.hypothesis)

  const slide = story[presentIndex]
  const total = story.length

  const goTo = useCallback((idx: number) => {
    if (idx < 0 || idx >= total) return
    setPresentIndex(idx)
    applySlide(story[idx])
  }, [story, total, setPresentIndex, applySlide])

  // Apply slide on mount and whenever index changes
  useEffect(() => {
    if (slide) applySlide(slide)
  }, [presentIndex])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') goTo(presentIndex + 1)
      if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   goTo(presentIndex - 1)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [presentIndex, goTo, onClose])

  if (!hypothesis || !slide) return null

  // Compute dim set: all ids NOT in focusedIds (if focusedIds is non-empty)
  const focusedIds = slide.focusedIds ?? []

  return (
    <div className="present-overlay">
      {/* Dim layer: covers elements not in focus — handled via CSS class on canvas */}

      {/* Caption box — bottom center */}
      <div className="present-caption-box">
        <div className="present-slide-title">{slide.title}</div>
        {slide.caption && <div className="present-caption-text">{slide.caption}</div>}
      </div>

      {/* Navigation */}
      <button
        className="present-nav present-nav-prev"
        onClick={() => goTo(presentIndex - 1)}
        disabled={presentIndex === 0}
        title="Previous (←)"
      >‹</button>
      <button
        className="present-nav present-nav-next"
        onClick={() => goTo(presentIndex + 1)}
        disabled={presentIndex === total - 1}
        title="Next (→)"
      >›</button>

      {/* Slide counter */}
      <div className="present-counter">{presentIndex + 1} / {total}</div>

      {/* Dot nav */}
      <div className="present-dots">
        {story.map((_, i) => (
          <button
            key={i}
            className={`present-dot${i === presentIndex ? ' present-dot-active' : ''}`}
            onClick={() => goTo(i)}
          />
        ))}
      </div>

      {/* Exit button */}
      <button className="present-exit" onClick={onClose} title="Exit (Esc)">✕ Exit</button>
    </div>
  )
}
