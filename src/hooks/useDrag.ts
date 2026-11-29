/**
 * useDrag — reusable drag hook that works correctly on localhost.
 * Uses document-level pointermove/pointerup so capture on the element
 * doesn't block movement. No pointer capture tricks needed on localhost.
 */
import { useRef, useCallback } from 'react'
import { useStore } from '../store'

interface DragOptions {
  onMove: (dx: number, dy: number) => void
  onEnd?: () => void
}

export function useDrag({ onMove, onEnd }: DragOptions) {
  const scale = useStore(s => s.view.scale)
  const tool = useStore(s => s.tool)
  const startRef = useRef<{ x: number; y: number } | null>(null)

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (tool === 'pan' || tool === 'connect') return
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    startRef.current = { x: e.clientX, y: e.clientY }

    const scaleSnap = scale  // capture scale at drag start

    const handleMove = (ev: PointerEvent) => {
      if (!startRef.current) return
      const dx = (ev.clientX - startRef.current.x) / scaleSnap
      const dy = (ev.clientY - startRef.current.y) / scaleSnap
      onMove(dx, dy)
    }

    const handleUp = () => {
      startRef.current = null
      document.removeEventListener('pointermove', handleMove)
      document.removeEventListener('pointerup', handleUp)
      onEnd?.()
    }

    document.addEventListener('pointermove', handleMove)
    document.addEventListener('pointerup', handleUp)
  }, [tool, scale, onMove, onEnd])

  return { onPointerDown }
}

/** Check if a point (px, py) is inside an anatomy compartment */
export function pointInAnatomy(px: number, py: number, anatomy: { x: number; y: number; w: number; h: number }) {
  return px >= anatomy.x && px <= anatomy.x + anatomy.w && py >= anatomy.y && py <= anatomy.y + anatomy.h
}

/** Find which anatomy compartment contains a given center point */
export function anatomyAtPoint(px: number, py: number, compartments: Array<{ id: string; x: number; y: number; w: number; h: number }>) {
  return compartments.find(a => pointInAnatomy(px, py, a)) ?? null
}
