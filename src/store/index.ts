import { create } from 'zustand'
import type { Hypothesis, HypothesisSummary, ViewState, Tool, Node, Cell, Edge, AnatomyCompartment, StorySlide } from '../types'

interface AppState {
  // hypotheses list
  hypotheses: HypothesisSummary[]
  activeId: string | null
  hypothesis: Hypothesis | null
  unlockedIds: Set<string>

  // canvas view
  view: ViewState
  tool: Tool

  // ui state
  selectedId: string | null
  selectedEdgeId: string | null
  connecting: string | null
  dirty: boolean
  highlightFilter: { prop: string; value: string }[]
  anatomyVisible: boolean
  history: Hypothesis[]
  future: Hypothesis[]
  focusedIds: string[]

  // story / present
  story: StorySlide[]
  presentIndex: number

  // actions: data
  loadHypotheses: () => Promise<void>
  loadHypothesis: (id: string) => Promise<void>
  saveHypothesis: () => Promise<void>
  createHypothesis: (title: string) => Promise<void>
  deleteHypothesis: (id: string) => Promise<void>
  renameHypothesis: (id: string, title: string) => Promise<void>
  setPassword: (id: string, password: string | null) => Promise<void>
  unlock: (id: string, password: string) => Promise<boolean>

  // actions: canvas objects
  pushHistory: () => void
  updateNode: (id: string, patch: Partial<Node>) => void
  updateNodeSilent: (id: string, patch: Partial<Node>) => void
  addNode: (node: Node) => void
  deleteNode: (id: string) => void
  updateCell: (id: string, patch: Partial<Cell>) => void
  addCell: (cell: Cell) => void
  deleteCell: (id: string) => void
  addEdge: (edge: Edge) => void
  deleteEdge: (id: string) => void
  updateEdge: (id: string, patch: Partial<Edge>) => void
  updateAnatomy: (id: string, patch: Partial<AnatomyCompartment>) => void
  addAnatomy: (a: AnatomyCompartment) => void
  deleteAnatomy: (id: string) => void

  // actions: view
  setView: (v: Partial<ViewState>) => void
  setTool: (t: Tool) => void
  setSelected: (id: string | null) => void
  setSelectedEdge: (id: string | null) => void
  setConnecting: (id: string | null) => void
  setHighlightFilter: (f: { prop: string; value: string }[]) => void
  setAnatomyVisible: (v: boolean) => void
  setFocusedIds: (ids: string[]) => void
  undo: () => void
  redo: () => void
  updateFinding: (findingId: string, patch: { confidence?: number; statement?: string }) => void

  // actions: story
  addSlide: (slide: StorySlide) => void
  updateSlide: (id: string, patch: Partial<StorySlide>) => void
  deleteSlide: (id: string) => void
  reorderSlide: (fromIdx: number, toIdx: number) => void
  applySlide: (slide: StorySlide) => void
  setPresentIndex: (idx: number) => void
}

const uid = (prefix = 'o') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

export const useStore = create<AppState>((set, get) => ({
  hypotheses: [],
  activeId: null,
  hypothesis: null,
  unlockedIds: new Set(),
  view: { x: 0, y: 0, scale: 1 },
  tool: 'select',
  selectedId: null,
  selectedEdgeId: null,
  connecting: null,
  dirty: false,
  highlightFilter: [],
  anatomyVisible: true,
  history: [],
  future: [],
  focusedIds: [],
  story: [],
  presentIndex: 0,

  loadHypotheses: async () => {
    const res = await fetch('/api/hypotheses')
    const list = await res.json()
    set({ hypotheses: list })
  },

  loadHypothesis: async (id) => {
    const res = await fetch(`/api/hypotheses/${id}`)
    if (!res.ok) return
    const data = await res.json()
    const h: Hypothesis = {
      cells: [],
      nodes: [],
      edges: [],
      anatomyCompartments: [],
      ...data.hypothesis,
    }
    set({ hypothesis: h, activeId: id, selectedId: null, selectedEdgeId: null, dirty: false, history: [], future: [], story: [], presentIndex: 0 })
  },

  saveHypothesis: async () => {
    const { hypothesis, activeId } = get()
    if (!hypothesis || !activeId) return
    await fetch(`/api/hypotheses/${activeId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'hypothesis-studio-hypothesis', schemaVersion: 1, hypothesis }),
    })
    set({ dirty: false })
  },

  createHypothesis: async (title) => {
    const id = uid('h')
    const h: Hypothesis = {
      id, title, stage: 'idea', confidence: 20,
      cells: [], nodes: [], edges: [], anatomyCompartments: [],
      sources: [], findings: [], pendingUpdates: [],
    }
    await fetch(`/api/hypotheses/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'hypothesis-studio-hypothesis', schemaVersion: 1, hypothesis: h }),
    })
    await get().loadHypotheses()
    await get().loadHypothesis(id)
  },

  deleteHypothesis: async (id) => {
    await fetch(`/api/hypotheses/${id}`, { method: 'DELETE' })
    const { activeId } = get()
    if (activeId === id) set({ hypothesis: null, activeId: null })
    await get().loadHypotheses()
  },

  renameHypothesis: async (id, title) => {
    const res = await fetch(`/api/hypotheses/${id}`)
    if (!res.ok) return
    const data = await res.json()
    const updated = { ...data, hypothesis: { ...data.hypothesis, title } }
    await fetch(`/api/hypotheses/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    })
    // Update in-memory hypothesis title if it's the active one
    const { hypothesis, activeId } = get()
    if (activeId === id && hypothesis) {
      set({ hypothesis: { ...hypothesis, title }, dirty: false })
    }
    await get().loadHypotheses()
  },

  setPassword: async (id, password) => {
    const res = await fetch(`/api/hypotheses/${id}`)
    if (!res.ok) return
    const data = await res.json()
    let access: any
    if (password === null) {
      // Remove password
      access = { enabled: false }
    } else {
      // Set new password using same hash as server: SHA-256(salt + \0 + password)
      const salt = crypto.randomUUID().replace(/-/g, '')
      const enc = new TextEncoder()
      const raw = enc.encode(salt + '\x00' + password)
      const hashBuf = await crypto.subtle.digest('SHA-256', raw)
      const hashB64 = btoa(String.fromCharCode(...new Uint8Array(hashBuf)))
      access = { enabled: true, salt, hash: hashB64 }
    }
    const updated = { ...data, hypothesis: { ...data.hypothesis, access } }
    await fetch(`/api/hypotheses/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    })
    // Mark as unlocked locally (we just set it, so we know the password)
    if (password !== null) {
      set(s => ({ unlockedIds: new Set([...s.unlockedIds, id]) }))
    }
    await get().loadHypotheses()
  },

  unlock: async (id, password) => {
    const res = await fetch(`/api/hypotheses/${id}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    const data = await res.json()
    if (data.ok) {
      set(s => ({ unlockedIds: new Set([...s.unlockedIds, id]) }))
      return true
    }
    return false
  },

  // ── history helpers ──
  undo: () => set(s => {
    if (!s.history.length || !s.hypothesis) return {}
    const prev = s.history[s.history.length - 1]
    return { hypothesis: prev, history: s.history.slice(0, -1), future: [s.hypothesis, ...s.future.slice(0, 49)], dirty: true }
  }),
  redo: () => set(s => {
    if (!s.future.length || !s.hypothesis) return {}
    const next = s.future[0]
    return { hypothesis: next, history: [...s.history.slice(-49), s.hypothesis], future: s.future.slice(1), dirty: true }
  }),

  // ── canvas mutations ──
  // Snapshot current hypothesis into history (called at drag start)
  pushHistory: () => set(s => {
    if (!s.hypothesis) return {}
    return { history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  updateNode: (id, patch) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, nodes: s.hypothesis.nodes.map(n => n.id === id ? { ...n, ...patch } : n) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  // Silent version: updates position without pushing to history (used during drag)
  updateNodeSilent: (id, patch) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, nodes: s.hypothesis.nodes.map(n => n.id === id ? { ...n, ...patch } : n) }
    return { dirty: true, hypothesis: h }
  }),
  addNode: (node) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, nodes: [...s.hypothesis.nodes, node] }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  deleteNode: (id) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, nodes: s.hypothesis.nodes.filter(n => n.id !== id), edges: s.hypothesis.edges.filter(e => e.from !== id && e.to !== id) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  updateCell: (id, patch) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, cells: s.hypothesis.cells.map(c => c.id === id ? { ...c, ...patch } : c) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  addCell: (cell) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, cells: [...s.hypothesis.cells, cell] }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  deleteCell: (id) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, cells: s.hypothesis.cells.filter(c => c.id !== id), nodes: s.hypothesis.nodes.map(n => n.cellId === id ? { ...n, cellId: undefined } : n) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  addEdge: (edge) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, edges: [...s.hypothesis.edges, edge] }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  deleteEdge: (id) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, edges: s.hypothesis.edges.filter(e => e.id !== id) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  updateEdge: (id, patch) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, edges: s.hypothesis.edges.map(e => e.id === id ? { ...e, ...patch } : e) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  updateAnatomy: (id, patch) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, anatomyCompartments: s.hypothesis.anatomyCompartments.map(a => a.id === id ? { ...a, ...patch } : a) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  addAnatomy: (a) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, anatomyCompartments: [...s.hypothesis.anatomyCompartments, a] }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),
  deleteAnatomy: (id) => set(s => {
    if (!s.hypothesis) return {}
    const h = { ...s.hypothesis, anatomyCompartments: s.hypothesis.anatomyCompartments.filter(a => a.id !== id), cells: s.hypothesis.cells.map(c => c.anatomyId === id ? { ...c, anatomyId: undefined } : c), nodes: s.hypothesis.nodes.map(n => n.anatomyId === id ? { ...n, anatomyId: undefined } : n) }
    return { dirty: true, hypothesis: h, history: [...s.history.slice(-49), s.hypothesis], future: [] }
  }),

  setView: (v) => set(s => ({ view: { ...s.view, ...v } })),
  setTool: (tool) => set({ tool, connecting: null }),
  setSelected: (selectedId) => set({ selectedId, selectedEdgeId: null }),
  setSelectedEdge: (selectedEdgeId) => set({ selectedEdgeId, selectedId: null }),
  setConnecting: (connecting) => set({ connecting }),
  setHighlightFilter: (highlightFilter) => set({ highlightFilter }),
  setAnatomyVisible: (anatomyVisible) => set({ anatomyVisible }),
  setFocusedIds: (focusedIds) => set({ focusedIds }),
  updateFinding: (findingId, patch) => set(s => {
    if (!s.hypothesis) return {}
    const findings = (s.hypothesis.findings ?? []).map(f => f.finding_id === findingId ? { ...f, ...patch } : f)
    return { dirty: true, hypothesis: { ...s.hypothesis, findings } }
  }),

  // ── story actions ──
  addSlide: (slide) => set(s => ({ story: [...s.story, slide] })),
  updateSlide: (id, patch) => set(s => ({
    story: s.story.map(sl => sl.id === id ? { ...sl, ...patch } : sl)
  })),
  deleteSlide: (id) => set(s => ({ story: s.story.filter(sl => sl.id !== id) })),
  reorderSlide: (fromIdx, toIdx) => set(s => {
    const arr = [...s.story]
    const [moved] = arr.splice(fromIdx, 1)
    arr.splice(toIdx, 0, moved)
    return { story: arr }
  }),
  applySlide: (slide) => set({
    view: { ...slide.view },
    highlightFilter: Array.isArray(slide.highlightFilter) ? slide.highlightFilter : (slide.highlightFilter ? [slide.highlightFilter] : []),
    anatomyVisible: slide.anatomyVisible,
    selectedId: slide.focusedIds[0] ?? null,
    selectedEdgeId: null,
  }),
  setPresentIndex: (presentIndex) => set({ presentIndex }),
}))

export { uid }
