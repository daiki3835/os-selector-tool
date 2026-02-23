export type TicketStatus =
  | 'Draft'
  | 'Review Requested'
  | 'Approved'
  | 'Rejected'
  | 'Executing'
  | 'Closed'

export interface WorkflowPhase {
  id: string
  name: string
  content: string
  order: number
  updated_at: string
}

export interface Hat {
  id: string
  name: string
  content: string
  order: number
  updated_at: string
}

export interface Rule {
  id: string
  name: string
  content: string
  order: number
  updated_at: string
}

export interface SpeechTemplate {
  id: string
  name: string
  content: string
  order: number
  updated_at: string
}

export interface ExceptionPattern {
  id: number
  name: string
  trigger: string
  root_cause: string
  prevention: string
  return_to_os: string
  notes: string
  linked_ticket_ids: number[]
  hit_count: number
  last_seen_at: string
  updated_at: string
}

export interface ExceptionTicketFields {
  exception_content: string
  reason: string
  risk: string
  alternatives: string
  my_judgment: string
  requested_decision: string
  due_date: string
  related_links: string
}

export interface ExceptionTicket {
  id: number
  title: string
  fields: ExceptionTicketFields
  status: TicketStatus
  standardization_notes: string
  created_at: string
  updated_at: string
}

export interface AppState {
  current_phase_id: string | null
  current_hat_id: string | null
  current_rule_id: string | null
  current_speech_id: string | null
  last_opened_at: string
}

export interface SelectionHistory {
  id: number
  phase_id: string | null
  hat_id: string | null
  rule_id: string | null
  speech_id: string | null
  selected_at: string
}

export interface AppData {
  wf_phases: WorkflowPhase[]
  hats: Hat[]
  rules: Rule[]
  speech_templates: SpeechTemplate[]
  exception_patterns: ExceptionPattern[]
  tasks: TaskEntry[]
  tickets: ExceptionTicket[]
  selection_history: SelectionHistory[]
  app_state: AppState
  next_ticket_id: number
  next_history_id: number
  next_pattern_id: number
  next_task_id: number
  updated_at: string
}

export interface TicketFilters {
  status: TicketStatus | 'All'
  keyword: string
}

export type LayerKind = 'phase' | 'hat' | 'rule' | 'speech'
export type TaskScope = '新規' | '既存'
export type TaskType = '実行' | 'パス回し' | 'MTG準備' | '調査'

export interface TaskEntry {
  id: number
  name: string
  scope: TaskScope
  related_rule_id: string | null
  done_criteria: string
  task_type: TaskType
  duration_minutes: number
  completed_at: string | null
  order: number
  created_at: string
  updated_at: string
}
