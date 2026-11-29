import { useRef, useCallback, useEffect } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useStore } from '../store'
import CellEl from './CellEl'
import NodeEl from './NodeEl'
import AnatomyEl from './AnatomyEl'
import EdgeLayer from './EdgeLayer'

export default function Canvas() {
  const hypothesis = useStore(s => s.hypothesis)
  const view = useStore(s => s.view)
  const tool = useStore(s => s.tool)
  const setView = useStore(s => s.setView)
  const setSelected = useStore(s => s.setSelected)
  const setSelectedEdge = useStore(s => s.setSelectedEdge)
  const connecting = useStore(s => s.connecting)
  const setConnecting = useStore(s => s.setConnecting)
  const anatomyVisible = useStore(s => s.anatomyVisible)
  const undo = useStore(s => s.undo)
  const redo = useStore(s => s.redo)

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo() }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [undo, redo])

  const canvasRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.target !== canvasRef.current && e.target !== canvasRef.current?.querySelector('#world')) return
    if (tool === 'pan' || e.button === 1) {
      e.preventDefault()
      panRef.current = { startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y }
      canvasRef.current?.setPointerCapture(e.pointerId)
      return
    }
    if (tool === 'select') {
      setSelected(null)
      setSelectedEdge(null)
    }
    if (connecting) setConnecting(null)
  }, [tool, view, connecting, setSelected, setSelectedEdge, setConnecting])

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current) return
    setView({
      x: panRef.current.origX + e.clientX - panRef.current.startX,
      y: panRef.current.origY + e.clientY - panRef.current.startY,
    })
  }, [setView])

  const onPointerUp = useCallback(() => { panRef.current = null }, [])

  // Capture wheel events before React/ancestor handlers can consume them.
  // The listener is on window, but only handles events whose target is in this canvas.
  useEffect(() => {
    if (!hypothesis) return

    function handleWheel(e: WheelEvent) {
      const canvas = canvasRef.current
      if (!canvas || !(e.target instanceof Node) || !canvas.contains(e.target)) return

      e.preventDefault()
      e.stopPropagation()

      // Read the latest Zustand state, avoiding stale event-handler closures.
      const { view: current, setView: updateView } = useStore.getState()
      const rect = canvas.getBoundingClientRect()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1

      if (e.ctrlKey || e.metaKey) {
        // Ctrl/Cmd + scroll = zoom toward cursor
        const cx = e.clientX - rect.left
        const cy = e.clientY - rect.top
        const wx = (cx - current.x) / current.scale
        const wy = (cy - current.y) / current.scale
        const nextScale = Math.min(2.4, Math.max(0.15, current.scale * Math.exp(-e.deltaY * unit * 0.0015)))
        updateView({ scale: nextScale, x: cx - wx * nextScale, y: cy - wy * nextScale })
        return
      }

      if (e.shiftKey) {
        // Shift + scroll = pan horizontal
        updateView({ x: current.x - (e.deltaX || e.deltaY) * unit })
        return
      }

      // Plain scroll = pan (vertical + horizontal trackpad)
      updateView({
        x: current.x - e.deltaX * unit,
        y: current.y - e.deltaY * unit,
      })
    }

    window.addEventListener('wheel', handleWheel, { capture: true, passive: false })
    return () => window.removeEventListener('wheel', handleWheel, true)
  }, [hypothesis])

  if (!hypothesis) {
    return (
      <div className="canvas-empty">
        <div className="canvas-empty-card">
          <h2>No hypothesis selected</h2>
          <p>Choose one from the sidebar or create a new one.</p>
        </div>
      </div>
    )
  }

  const worldStyle = {
    transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
    transformOrigin: '0 0',
    width: 10000,
    height: 7000,
    position: 'absolute' as const,
  }

  return (
    <div
      ref={canvasRef}
      className={`canvas ${tool === 'pan' ? 'panning' : ''} ${connecting ? 'connecting' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <div id="world" style={worldStyle}>
        {anatomyVisible && hypothesis.anatomyCompartments.map(a => <AnatomyEl key={a.id} anatomy={a} />)}
        {hypothesis.cells.map(c => <CellEl key={c.id} cell={c} />)}
        {hypothesis.nodes.map(n => <NodeEl key={n.id} node={n} />)}
        <EdgeLayer />
      </div>
    </div>
  )
}
