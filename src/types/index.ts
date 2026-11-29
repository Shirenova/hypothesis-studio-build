// Core data types — compatible with Eitan's JSON format

export interface Access {
  enabled: boolean
  salt?: string
  hash?: string
}

export interface Node {
  id: string
  label: string
  kind: string
  x: number
  y: number
  localization?: string
  process_scope?: string
  canvas_role?: string
  cellId?: string
  anatomyId?: string
  notes?: string
  riskFactor?: boolean
  driver?: boolean
  confidence?: number
  evidenceLinks?: string[]
}

export interface Cell {
  id: string
  label: string
  type: string
  x: number
  y: number
  w: number
  h: number
  color: string
  notes?: string
  anatomyId?: string
}

export interface Edge {
  id: string
  from: string
  to: string
  type: string
  label?: string
  confidence?: number
  evidenceStatus?: string
  citations?: string[]
  assessedBy?: string
  watchLiterature?: boolean
}

export interface AnatomyCompartment {
  id: string
  label: string
  type: string
  x: number
  y: number
  w: number
  h: number
  color?: string
}

export interface Source {
  source_id: string
  type?: string
  title?: string
  citation?: string
  doi?: string
  year?: number
}

export interface Finding {
  finding_id: string
  statement: string
  support?: string
  evidence_type?: string
  confidence?: number
  source_id?: string
}

export interface ModelUpdate {
  proposal_id: string
  action: 'add_node' | 'add_edge' | 'no_change'
  finding_ids?: string[]
  proposal?: Partial<Node>
  status?: 'pending' | 'accepted' | 'rejected' | 'deferred'
}

// ── Narrative Story ───────────────────────────────────────────────────────────

export interface NarrativeSection {
  id: string
  title: string
  text: string
  nodeIds: string[]
  highlightAll?: boolean
  zoom?: { cx: number; cy: number; scale: number } | null
}

export interface NarrativeStory {
  title: string
  subtitle?: string
  generated?: string
  sections: NarrativeSection[]
}

// ── Slide-based Story (legacy / present mode) ─────────────────────────────────

export interface StorySlide {
  id: string
  title: string
  caption: string
  view: ViewState
  highlightFilter: { prop: string; value: string } | null
  anatomyVisible: boolean
  /** IDs of nodes / cells / edges to spotlight (dim everything else). Empty = show all. */
  focusedIds: string[]
}

export interface Hypothesis {
  id: string
  title: string
  stage?: string
  confidence?: number
  question?: string
  notes?: string
  access?: Access
  cells: Cell[]
  nodes: Node[]
  edges: Edge[]
  anatomyCompartments: AnatomyCompartment[]
  sources?: Source[]
  findings?: Finding[]
  pendingUpdates?: ModelUpdate[]
  story?: NarrativeStory
  storyEnabled?: boolean
}

export interface HypothesisFile {
  format: string
  schemaVersion: number
  hypothesis: Hypothesis
}

export interface HypothesisSummary {
  id: string
  title: string
  stage: string
  confidence: number
  protected: boolean
  file: string
}

export interface ViewState {
  x: number
  y: number
  scale: number
}

export type Tool = 'select' | 'pan' | 'connect'
