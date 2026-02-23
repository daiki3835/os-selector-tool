import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { createDefaultData } from './data/defaults'
import { loadAppData, loadBackupData, restoreFromLegacy, saveAppData, LEGACY_KEYS } from './lib/storage'
import type {
  AppData,
  ExceptionPattern,
  ExceptionTicket,
  ExceptionTicketFields,
  LayerKind,
  TaskEntry,
  TaskScope,
  TaskType,
  TicketFilters,
  TicketStatus,
} from './types'

const STATUS_OPTIONS: TicketStatus[] = [
  'Draft',
  'Review Requested',
  'Approved',
  'Rejected',
  'Executing',
  'Closed',
]

const EMPTY_TICKET_FIELDS: ExceptionTicketFields = {
  exception_content: '',
  reason: '',
  risk: '',
  alternatives: '',
  my_judgment: '',
  requested_decision: '',
  due_date: '',
  related_links: '',
}

const REQUIRED_FIELD_LABELS: Array<{ key: keyof ExceptionTicketFields; label: string }> = [
  { key: 'exception_content', label: '例外内容' },
  { key: 'reason', label: '理由（事実）' },
  { key: 'risk', label: 'リスク' },
  { key: 'alternatives', label: '代替案' },
  { key: 'my_judgment', label: '自分の判断案（A案）' },
  { key: 'requested_decision', label: '上長に求める判断（Yes/No形式）' },
  { key: 'due_date', label: '期限' },
]
const TASK_SCOPE_OPTIONS: TaskScope[] = ['新規', '既存']
const TASK_TYPE_OPTIONS: TaskType[] = ['実行', 'パス回し', 'MTG準備', '調査']

const now = () => new Date().toISOString()

const formatDate = (iso: string): string => new Date(iso).toLocaleString('ja-JP')

const extractTitle = (fields: ExceptionTicketFields): string => {
  const line = fields.exception_content.trim().split('\n')[0]
  return line || '無題の例外チケット'
}

const getMissingRequiredFields = (fields: ExceptionTicketFields): string[] =>
  REQUIRED_FIELD_LABELS.filter(({ key }) => fields[key].trim() === '').map(({ label }) => label)

const generateApprovalText = (ticket: ExceptionTicket): string => {
  const { fields } = ticket
  return [
    `【例外承認依頼】${ticket.title}`,
    '',
    `- 例外内容: ${fields.exception_content}`,
    `- 理由（事実）: ${fields.reason}`,
    `- リスク: ${fields.risk}`,
    `- 代替案: ${fields.alternatives}`,
    `- 自分の判断案（A案）: ${fields.my_judgment}`,
    `- 上長に求める判断（Yes/No形式）: ${fields.requested_decision}`,
    `- 期限: ${fields.due_date}`,
    `- 関連リンク: ${fields.related_links || 'なし'}`,
    '',
    'ご確認のうえ、Yes / Noでご判断をお願いします。',
  ].join('\n')
}

const STRUCTURE_RULE_COMMENTS = [
  '// OS Selector Structured Data (JSONC)',
  '// ルール:',
  '// 1) トップレベル必須キー: wf_phases, hats, rules, speech_templates, exception_patterns, tasks, tickets, selection_history, app_state',
  '// 2) 各レイヤー要素必須: id(string), name(string), content(string), order(number)',
  '// 3) app_stateの選択IDは string | null',
  '// 4) tasks/tickets/exception_patterns は運用履歴。空配列でも可',
  '// 4.1) tasks要素必須: id, name, scope, related_rule_id, done_criteria, task_type, duration_minutes, created_at (completed_at/order/updated_atは任意)',
  '// 5) このコメントは削除しなくてもインポート可能',
]

const stripJsonComments = (text: string): string =>
  text
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, '')
    .trim()

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isLayerItem = (value: unknown): value is { id: string; name: string; content: string; order: number } =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.name === 'string' &&
  typeof value.content === 'string' &&
  typeof value.order === 'number'

const isTaskItem = (value: unknown): boolean => {
  if (!isRecord(value)) return false
  const scope = value.scope
  const taskType = value.task_type
  return (
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.done_criteria === 'string' &&
    typeof value.duration_minutes === 'number' &&
    typeof value.created_at === 'string' &&
    (value.completed_at === undefined || value.completed_at === null || typeof value.completed_at === 'string') &&
    (scope === undefined || scope === '新規' || scope === '既存') &&
    (value.related_rule_id === undefined || value.related_rule_id === null || typeof value.related_rule_id === 'string') &&
    (taskType === undefined || taskType === '実行' || taskType === 'パス回し' || taskType === 'MTG準備' || taskType === '調査')
  )
}

const normalizeTask = (task: TaskEntry, index: number): TaskEntry => ({
  ...task,
  scope: task.scope === '既存' ? '既存' : '新規',
  related_rule_id: task.related_rule_id ?? null,
  task_type: task.task_type ?? '実行',
  duration_minutes: task.duration_minutes > 0 ? task.duration_minutes : 20,
  completed_at: task.completed_at ?? null,
  order: typeof task.order === 'number' ? task.order : index + 1,
  updated_at: task.updated_at || task.created_at,
})

const isValidImportShape = (value: unknown): value is AppData => {
  if (!isRecord(value)) return false
  if (!Array.isArray(value.wf_phases) || !value.wf_phases.every(isLayerItem)) return false
  if (!Array.isArray(value.hats) || !value.hats.every(isLayerItem)) return false
  if (!Array.isArray(value.rules) || !value.rules.every(isLayerItem)) return false
  if (!Array.isArray(value.speech_templates) || !value.speech_templates.every(isLayerItem)) return false
  if (!Array.isArray(value.exception_patterns)) return false
  if (!Array.isArray(value.tasks) || !value.tasks.every(isTaskItem)) return false
  if (!Array.isArray(value.tickets)) return false
  if (!Array.isArray(value.selection_history)) return false
  if (!isRecord(value.app_state)) return false

  const appState = value.app_state as Record<string, unknown>
  const nullableString = (v: unknown): boolean => typeof v === 'string' || v === null

  return (
    nullableString(appState.current_phase_id) &&
    nullableString(appState.current_hat_id) &&
    nullableString(appState.current_rule_id) &&
    nullableString(appState.current_speech_id) &&
    typeof appState.last_opened_at === 'string' &&
    typeof value.next_ticket_id === 'number' &&
    typeof value.next_history_id === 'number' &&
    typeof value.next_pattern_id === 'number' &&
    typeof value.next_task_id === 'number'
  )
}

const buildJsonDocument = (payload: AppData): string => {
  const json = JSON.stringify(payload, null, 2)
  return `${STRUCTURE_RULE_COMMENTS.join('\n')}\n${json}`
}

function App() {
  const [data, setData] = useState<AppData>(() => loadAppData())
  const [ticketDraft, setTicketDraft] = useState<ExceptionTicketFields>(EMPTY_TICKET_FIELDS)
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null)
  const [taskDraft, setTaskDraft] = useState<
    Omit<TaskEntry, 'id' | 'created_at' | 'updated_at' | 'order' | 'completed_at'>
  >({
    name: '',
    scope: '新規',
    related_rule_id: null,
    done_criteria: '',
    task_type: '実行',
    duration_minutes: 20,
  })
  const [filters, setFilters] = useState<TicketFilters>({ status: 'All', keyword: '' })
  const [approvalText, setApprovalText] = useState('')
  const [feedback, setFeedback] = useState('')
  const [isDirty, setIsDirty] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [openPanels, setOpenPanels] = useState({
    phase: false,
    hat: false,
    rule: true,
    speech: false,
    exception: true,
    patterns: false,
    admin: false,
  })
  const [adminLayer, setAdminLayer] = useState<LayerKind>('phase')
  const [adminItemId, setAdminItemId] = useState<string>('')
  const [draggedAdminId, setDraggedAdminId] = useState<string | null>(null)
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null)
  const [expandedTaskIds, setExpandedTaskIds] = useState<number[]>([])
  const [expandedCompletedTaskIds, setExpandedCompletedTaskIds] = useState<number[]>([])
  const [isTaskPanelOpen, setIsTaskPanelOpen] = useState(false)
  const [pendingExecutionConfirm, setPendingExecutionConfirm] = useState(false)
  const [executionChecks, setExecutionChecks] = useState({
    priority: false,
    growth: false,
    debt: false,
  })
  const [activePage, setActivePage] = useState<'main' | 'completed'>('main')
  const [importText, setImportText] = useState('')
  const [isImportOpen, setIsImportOpen] = useState(false)
  const saveTimerRef = useRef<number | null>(null)
  const latestDataRef = useRef(data)

  useEffect(() => {
    setData((prev) => ({
      ...prev,
      app_state: {
        ...prev.app_state,
        last_opened_at: now(),
      },
    }))
  }, [])

  useEffect(() => {
    latestDataRef.current = data
  }, [data])

  const persistData = (snapshot: AppData, message?: string): void => {
    saveAppData(snapshot)
    setIsDirty(false)
    setLastSavedAt(now())
    if (message) setFeedback(message)
  }

  useEffect(() => {
    setIsDirty(true)
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    saveTimerRef.current = window.setTimeout(() => persistData(data), 450)

    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    }
  }, [data])

  useEffect(() => {
    const flushOnExit = (): void => {
      if (isDirty) persistData(latestDataRef.current)
    }
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') flushOnExit()
    }

    window.addEventListener('beforeunload', flushOnExit)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.removeEventListener('beforeunload', flushOnExit)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isDirty])

  const wfPhases = useMemo(
    () => [...data.wf_phases].sort((a, b) => a.order - b.order),
    [data.wf_phases],
  )
  const hats = useMemo(() => [...data.hats].sort((a, b) => a.order - b.order), [data.hats])
  const rules = useMemo(() => [...data.rules].sort((a, b) => a.order - b.order), [data.rules])
  const speechTemplates = useMemo(
    () => [...data.speech_templates].sort((a, b) => a.order - b.order),
    [data.speech_templates],
  )

  const currentPhase = data.app_state.current_phase_id
    ? wfPhases.find((phase) => phase.id === data.app_state.current_phase_id) ?? null
    : null
  const currentHat = data.app_state.current_hat_id
    ? hats.find((hat) => hat.id === data.app_state.current_hat_id) ?? null
    : null
  const currentRule = data.app_state.current_rule_id
    ? rules.find((rule) => rule.id === data.app_state.current_rule_id) ?? null
    : null
  const currentSpeech = data.app_state.current_speech_id
    ? speechTemplates.find((template) => template.id === data.app_state.current_speech_id) ?? null
    : null

  const selectedTicket = data.tickets.find((ticket) => ticket.id === selectedTicketId) ?? null

  const filteredTickets = useMemo(() => {
    const keyword = filters.keyword.trim().toLowerCase()
    return data.tickets
      .filter((ticket) => (filters.status === 'All' ? true : ticket.status === filters.status))
      .filter((ticket) => {
        if (!keyword) return true
        return [ticket.title, ticket.fields.exception_content, ticket.fields.reason, ticket.fields.risk]
          .join(' ')
          .toLowerCase()
          .includes(keyword)
      })
      .sort((a, b) => {
        if (!a.fields.due_date && !b.fields.due_date) return b.id - a.id
        if (!a.fields.due_date) return 1
        if (!b.fields.due_date) return -1
        return a.fields.due_date.localeCompare(b.fields.due_date)
      })
  }, [data.tickets, filters])

  const patternRanking = useMemo(
    () => [...data.exception_patterns].sort((a, b) => b.hit_count - a.hit_count),
    [data.exception_patterns],
  )

  const orderedTasks = useMemo(
    () =>
      [...data.tasks]
        .map((task, index) => normalizeTask(task, index))
        .sort((a, b) => a.order - b.order),
    [data.tasks],
  )
  const activeTasks = useMemo(() => orderedTasks.filter((task) => !task.completed_at), [orderedTasks])
  const completedTasks = useMemo(
    () =>
      orderedTasks
        .filter((task) => task.completed_at)
        .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || '')),
    [orderedTasks],
  )

  useEffect(() => {
    const ids = new Set(activeTasks.map((task) => task.id))
    setExpandedTaskIds((prev) => prev.filter((id) => ids.has(id)))
  }, [activeTasks])

  useEffect(() => {
    const ids = new Set(completedTasks.map((task) => task.id))
    setExpandedCompletedTaskIds((prev) => prev.filter((id) => ids.has(id)))
  }, [completedTasks])

  const missingForSelected = selectedTicket ? getMissingRequiredFields(selectedTicket.fields) : []

  const updateSelection = (patch: Partial<AppData['app_state']>): void => {
    setData((prev) => {
      const nextState = { ...prev.app_state, ...patch }
      return {
        ...prev,
        app_state: nextState,
        selection_history: [
          {
            id: prev.next_history_id,
            phase_id: nextState.current_phase_id,
            hat_id: nextState.current_hat_id,
            rule_id: nextState.current_rule_id,
            speech_id: nextState.current_speech_id,
            selected_at: now(),
          },
          ...prev.selection_history,
        ].slice(0, 300),
        next_history_id: prev.next_history_id + 1,
      }
    })
  }

  const updateCurrentContent = (layer: LayerKind, content: string): void => {
    setData((prev) => {
      if (layer === 'phase' && currentPhase) {
        return {
          ...prev,
          wf_phases: prev.wf_phases.map((item) =>
            item.id === currentPhase.id ? { ...item, content, updated_at: now() } : item,
          ),
        }
      }
      if (layer === 'hat' && currentHat) {
        return {
          ...prev,
          hats: prev.hats.map((item) => (item.id === currentHat.id ? { ...item, content, updated_at: now() } : item)),
        }
      }
      if (layer === 'rule' && currentRule) {
        return {
          ...prev,
          rules: prev.rules.map((item) =>
            item.id === currentRule.id ? { ...item, content, updated_at: now() } : item,
          ),
        }
      }
      if (layer === 'speech' && currentSpeech) {
        return {
          ...prev,
          speech_templates: prev.speech_templates.map((item) =>
            item.id === currentSpeech.id ? { ...item, content, updated_at: now() } : item,
          ),
        }
      }
      return prev
    })
  }

  const createTicket = (): void => {
    setData((prev) => {
      const ticket: ExceptionTicket = {
        id: prev.next_ticket_id,
        title: extractTitle(ticketDraft),
        fields: ticketDraft,
        status: 'Draft',
        standardization_notes: '',
        created_at: now(),
        updated_at: now(),
      }
      return {
        ...prev,
        tickets: [ticket, ...prev.tickets],
        next_ticket_id: prev.next_ticket_id + 1,
      }
    })
    setSelectedTicketId(data.next_ticket_id)
    setTicketDraft(EMPTY_TICKET_FIELDS)
    setFeedback('例外チケットを保存しました。')
  }

  const validateTaskDraft = (): boolean => {
    if (!taskDraft.name.trim()) {
      setFeedback('タスク名を入力してください。')
      return false
    }
    if (!taskDraft.done_criteria.trim()) {
      setFeedback('完了条件を入力してください。')
      return false
    }
    if (taskDraft.scope === '既存' && !taskDraft.related_rule_id) {
      setFeedback('既存タスクは紐づくルールOSを選択してください。')
      return false
    }
    if (taskDraft.duration_minutes <= 0) {
      setFeedback('実行時間（分）を入力してください。')
      return false
    }
    return true
  }

  const createTask = (): void => {
    if (!validateTaskDraft()) return

    setData((prev) => {
      const maxOrder = prev.tasks.reduce((max, task, index) => {
        const order = typeof task.order === 'number' ? task.order : index + 1
        return Math.max(max, order)
      }, 0)
      const entry: TaskEntry = {
        id: prev.next_task_id,
        name: taskDraft.name.trim(),
        scope: taskDraft.scope,
        related_rule_id: taskDraft.scope === '既存' ? taskDraft.related_rule_id : null,
        done_criteria: taskDraft.done_criteria.trim(),
        task_type: taskDraft.task_type,
        duration_minutes: taskDraft.duration_minutes,
        completed_at: null,
        order: maxOrder + 1,
        created_at: now(),
        updated_at: now(),
      }
      return {
        ...prev,
        tasks: [entry, ...prev.tasks],
        next_task_id: prev.next_task_id + 1,
      }
    })

    setTaskDraft({
      name: '',
      scope: '新規',
      related_rule_id: null,
      done_criteria: '',
      task_type: '実行',
      duration_minutes: 20,
    })
    setExecutionChecks({ priority: false, growth: false, debt: false })
    setFeedback('タスクを記録しました。')
  }

  const requestCreateTask = (): void => {
    if (!validateTaskDraft()) return
    if (taskDraft.task_type === '実行') {
      setExecutionChecks({ priority: false, growth: false, debt: false })
      setPendingExecutionConfirm(true)
      return
    }
    createTask()
  }

  const deleteTask = (taskId: number): void => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((task) => task.id !== taskId),
    }))
    setExpandedTaskIds((prev) => prev.filter((id) => id !== taskId))
    setExpandedCompletedTaskIds((prev) => prev.filter((id) => id !== taskId))
    setFeedback(`タスク ${taskId} を削除しました。`)
  }

  const updateTask = (taskId: number, patch: Partial<TaskEntry>): void => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              ...patch,
              updated_at: now(),
            }
          : task,
      ),
    }))
  }

  const reorderTasks = (fromId: number, toId: number): void => {
    if (fromId === toId) return
    const items = [...activeTasks]
    const fromIndex = items.findIndex((task) => task.id === fromId)
    const toIndex = items.findIndex((task) => task.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const [moved] = items.splice(fromIndex, 1)
    items.splice(toIndex, 0, moved)
    const byId = new Map(items.map((task, index) => [task.id, index + 1]))

    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => ({
        ...task,
        order: task.completed_at ? task.order : byId.get(task.id) ?? task.order,
        updated_at: now(),
      })),
    }))
  }

  const toggleTaskExpand = (taskId: number): void => {
    setExpandedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    )
  }

  const expandAllTasks = (): void => {
    setExpandedTaskIds(activeTasks.map((task) => task.id))
  }

  const collapseAllTasks = (): void => {
    setExpandedTaskIds([])
  }

  const toggleCompletedTaskExpand = (taskId: number): void => {
    setExpandedCompletedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    )
  }

  const completeTask = (taskId: number): void => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              completed_at: now(),
              updated_at: now(),
            }
          : task,
      ),
    }))
    setExpandedTaskIds((prev) => prev.filter((id) => id !== taskId))
    setFeedback(`タスク ${taskId} を完了にしました。`)
  }

  const restoreCompletedTask = (taskId: number): void => {
    const maxOrder = activeTasks.reduce((max, task, index) => Math.max(max, task.order ?? index + 1), 0)
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              completed_at: null,
              order: maxOrder + 1,
              updated_at: now(),
            }
          : task,
      ),
    }))
    setFeedback(`タスク ${taskId} を復旧しました。`)
  }

  const updateTicket = (ticketId: number, updater: (ticket: ExceptionTicket) => ExceptionTicket): void => {
    setData((prev) => ({
      ...prev,
      tickets: prev.tickets.map((ticket) =>
        ticket.id === ticketId
          ? {
              ...updater(ticket),
              updated_at: now(),
            }
          : ticket,
      ),
    }))
  }

  const handleStatusChange = (ticket: ExceptionTicket, nextStatus: TicketStatus): void => {
    const missing = getMissingRequiredFields(ticket.fields)
    if (nextStatus === 'Executing' && missing.length > 0) {
      setFeedback(`必須項目が不足しているためExecutingにできません: ${missing.join(' / ')}`)
      return
    }
    if (nextStatus === 'Executing' && ticket.status !== 'Approved') {
      setFeedback('Executingに進めるには、先にApprovedにしてください。')
      return
    }
    if (nextStatus === 'Closed' && ticket.standardization_notes.trim() === '') {
      setFeedback('Closedにするには「標準化候補（学び）」の入力が必要です。')
      return
    }

    updateTicket(ticket.id, (current) => ({ ...current, status: nextStatus }))
    setFeedback(`チケット ${ticket.id} を ${nextStatus} に更新しました。`)
  }

  const registerPattern = (ticket: ExceptionTicket): void => {
    if (ticket.standardization_notes.trim() === '') {
      setFeedback('まず「標準化候補（学び）」を記入してください。')
      return
    }

    const patternName = ticket.fields.exception_content.split('\n')[0].trim() || `パターン-${ticket.id}`

    setData((prev) => {
      const existed = prev.exception_patterns.find((item) => item.name === patternName)
      if (existed) {
        return {
          ...prev,
          exception_patterns: prev.exception_patterns.map((item) =>
            item.id === existed.id
              ? {
                  ...item,
                  trigger: ticket.fields.reason,
                  root_cause: ticket.fields.risk,
                  prevention: ticket.standardization_notes,
                  return_to_os: `${currentHat?.name ?? '未選択'} / ${currentRule?.name ?? '未選択'}`,
                  notes: ticket.fields.alternatives,
                  linked_ticket_ids: Array.from(new Set([...item.linked_ticket_ids, ticket.id])),
                  hit_count: item.hit_count + 1,
                  last_seen_at: now(),
                  updated_at: now(),
                }
              : item,
          ),
        }
      }

      const newPattern: ExceptionPattern = {
        id: prev.next_pattern_id,
        name: patternName,
        trigger: ticket.fields.reason,
        root_cause: ticket.fields.risk,
        prevention: ticket.standardization_notes,
        return_to_os: `${currentHat?.name ?? '未選択'} / ${currentRule?.name ?? '未選択'}`,
        notes: ticket.fields.alternatives,
        linked_ticket_ids: [ticket.id],
        hit_count: 1,
        last_seen_at: now(),
        updated_at: now(),
      }

      return {
        ...prev,
        exception_patterns: [newPattern, ...prev.exception_patterns],
        next_pattern_id: prev.next_pattern_id + 1,
      }
    })

    setFeedback(`イレギュラーパターン「${patternName}」を記録しました。`)
  }

  const deleteTicket = (ticketId: number): void => {
    const target = data.tickets.find((ticket) => ticket.id === ticketId)
    if (!target) return

    const confirmed = window.confirm(`チケット ${ticketId}「${target.title}」を削除しますか？`)
    if (!confirmed) return

    setData((prev) => ({
      ...prev,
      tickets: prev.tickets.filter((ticket) => ticket.id !== ticketId),
    }))
    setApprovalText('')
    setSelectedTicketId((prev) => (prev === ticketId ? null : prev))
    setFeedback(`チケット ${ticketId} を削除しました。`)
  }

  const copyText = async (text: string, successMessage: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      setFeedback(successMessage)
    } catch (error) {
      console.error(error)
      setFeedback('コピーに失敗しました。')
    }
  }

  const exportJson = (): void => {
    const payload = buildJsonDocument(data)
    void copyText(payload, 'JSONをコピーしました。')
  }

  const exportJsonFile = (): void => {
    const payload = buildJsonDocument(data)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `os-selector-export-${new Date().toISOString().slice(0, 10)}.jsonc`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    setFeedback('JSONCファイルを出力しました。')
  }

  const exportMarkdown = (): void => {
    const lines: string[] = []
    lines.push('# OS Selector Export')
    lines.push(`- ExportedAt: ${now()}`)
    lines.push('')

    const pushSection = (title: string, items: { name: string; content: string }[]) => {
      lines.push(`## ${title}`)
      lines.push('')
      items.forEach((item) => {
        lines.push(`### ${item.name}`)
        lines.push('')
        lines.push(item.content)
        lines.push('')
      })
    }

    pushSection('WF Phases', wfPhases.map((item) => ({ name: item.name, content: item.content })))
    pushSection('Hats', hats.map((item) => ({ name: item.name, content: item.content })))
    pushSection('Rules', rules.map((item) => ({ name: item.name, content: item.content })))
    pushSection('Speech Templates', speechTemplates.map((item) => ({ name: item.name, content: item.content })))

    if (data.exception_patterns.length > 0) {
      lines.push('## Exception Patterns')
      lines.push('')
      data.exception_patterns.forEach((pattern) => {
        lines.push(`### ${pattern.name} (${pattern.hit_count}件)`)
        lines.push('')
        lines.push(`- 再発要因: ${pattern.root_cause}`)
        lines.push(`- 再発防止: ${pattern.prevention}`)
        lines.push(`- 還元先: ${pattern.return_to_os}`)
        lines.push(`- トリガー: ${pattern.trigger}`)
        lines.push(`- 備考: ${pattern.notes}`)
        lines.push('')
      })
    }

    const markdown = lines.join('\n').trim()
    void copyText(markdown, 'Markdownをコピーしました。')
  }

  const openImport = (): void => {
    setImportText('')
    setIsImportOpen(true)
  }

  const applyImport = (): void => {
    if (!importText.trim()) {
      setFeedback('インポート用テキストが空です。')
      return
    }
    try {
      const parsed: unknown = JSON.parse(stripJsonComments(importText))
      if (!isValidImportShape(parsed)) {
        setFeedback('構造バリデーションに失敗しました。JSON形式と必須キーを確認してください。')
        return
      }
      setData({
        ...parsed,
        tasks: parsed.tasks.map((task, index) => normalizeTask(task, index)),
      })
      setFeedback('インポートが完了しました。')
      setIsImportOpen(false)
      setImportText('')
    } catch (error) {
      console.error(error)
      setFeedback('JSON/JSONCの解析に失敗しました。形式を確認してください。')
    }
  }

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      setImportText(text)
      setIsImportOpen(true)
    } catch (error) {
      console.error(error)
      setFeedback('ファイル読み込みに失敗しました。')
    }
  }

  const copyApprovalText = async (ticket: ExceptionTicket): Promise<void> => {
    const text = generateApprovalText(ticket)
    setApprovalText(text)
    await copyText(text, '承認依頼文をコピーしました。')
  }

  const restoreFromBackup = (): void => {
    const backup = loadBackupData()
    if (!backup) {
      setFeedback('復元できるバックアップがありません。')
      return
    }
    setData(backup)
    setFeedback('1世代前のバックアップから復元しました。')
  }

  const restoreLegacy = (): void => {
    const restored = restoreFromLegacy()
    if (!restored) {
      setFeedback(`旧データが見つかりませんでした (${LEGACY_KEYS.join(', ')})`)
      return
    }
    setData(restored)
    setFeedback('旧データから復旧しました。')
  }

  const saveNow = (): void => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    persistData(data, '手動で保存しました。')
  }

  const resetAll = (): void => {
    if (!window.confirm('初期設定に戻しますか？現在データは失われます。')) return
    setData(createDefaultData())
    setFeedback('初期設定にリセットしました。')
  }

  const getAdminItems = () => {
    if (adminLayer === 'phase') return wfPhases
    if (adminLayer === 'hat') return hats
    if (adminLayer === 'rule') return rules
    return speechTemplates
  }

  const adminItems = getAdminItems()
  const adminItem = adminItems.find((item) => item.id === adminItemId) ?? adminItems[0]

  useEffect(() => {
    if (adminItems.length > 0 && !adminItems.find((item) => item.id === adminItemId)) {
      setAdminItemId(adminItems[0].id)
    }
  }, [adminItems, adminItemId])

  const updateAdminItem = (field: 'name' | 'content', value: string): void => {
    if (!adminItem) return
    setData((prev) => {
      const updater = (item: { id: string; name: string; content: string; order: number; updated_at: string }) =>
        item.id === adminItem.id ? { ...item, [field]: value, updated_at: now() } : item

      if (adminLayer === 'phase') return { ...prev, wf_phases: prev.wf_phases.map(updater) }
      if (adminLayer === 'hat') return { ...prev, hats: prev.hats.map(updater) }
      if (adminLayer === 'rule') return { ...prev, rules: prev.rules.map(updater) }
      return { ...prev, speech_templates: prev.speech_templates.map(updater) }
    })
  }

  const addAdminItem = (): void => {
    const id = `${adminLayer}-${Math.random().toString(36).slice(2, 8)}`
    const maxOrder = adminItems.reduce((max, item) => Math.max(max, item.order ?? 0), 0)
    const entry = { id, name: '新規項目', content: 'ここに本文を入力', order: maxOrder + 1, updated_at: now() }

    setData((prev) => {
      if (adminLayer === 'phase') return { ...prev, wf_phases: [...prev.wf_phases, entry] }
      if (adminLayer === 'hat') return { ...prev, hats: [...prev.hats, entry] }
      if (adminLayer === 'rule') return { ...prev, rules: [...prev.rules, entry] }
      return { ...prev, speech_templates: [...prev.speech_templates, entry] }
    })

    setAdminItemId(id)
  }

  const deleteAdminItem = (): void => {
    if (!adminItem) return
    if (!window.confirm(`「${adminItem.name}」を削除しますか？`)) return

    setData((prev) => {
      if (adminLayer === 'phase' && prev.wf_phases.length > 1) {
        const next = prev.wf_phases.filter((item) => item.id !== adminItem.id)
        const phaseId = prev.app_state.current_phase_id === adminItem.id ? next[0].id : prev.app_state.current_phase_id
        return { ...prev, wf_phases: next, app_state: { ...prev.app_state, current_phase_id: phaseId } }
      }
      if (adminLayer === 'hat' && prev.hats.length > 1) {
        const next = prev.hats.filter((item) => item.id !== adminItem.id)
        const hatId = prev.app_state.current_hat_id === adminItem.id ? next[0].id : prev.app_state.current_hat_id
        return { ...prev, hats: next, app_state: { ...prev.app_state, current_hat_id: hatId } }
      }
      if (adminLayer === 'rule' && prev.rules.length > 1) {
        const next = prev.rules.filter((item) => item.id !== adminItem.id)
        const ruleId = prev.app_state.current_rule_id === adminItem.id ? next[0].id : prev.app_state.current_rule_id
        return { ...prev, rules: next, app_state: { ...prev.app_state, current_rule_id: ruleId } }
      }
      if (adminLayer === 'speech' && prev.speech_templates.length > 1) {
        const next = prev.speech_templates.filter((item) => item.id !== adminItem.id)
        const speechId =
          prev.app_state.current_speech_id === adminItem.id ? next[0].id : prev.app_state.current_speech_id
        return { ...prev, speech_templates: next, app_state: { ...prev.app_state, current_speech_id: speechId } }
      }
      return prev
    })
  }

  const reorderAdminItems = (fromId: string, toId: string): void => {
    if (fromId === toId) return
    const ordered = [...adminItems]
    const fromIndex = ordered.findIndex((item) => item.id === fromId)
    const toIndex = ordered.findIndex((item) => item.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const [moved] = ordered.splice(fromIndex, 1)
    ordered.splice(toIndex, 0, moved)

    setData((prev) => {
      const reordered = ordered.map((item, index) => ({
        ...item,
        order: index + 1,
        updated_at: now(),
      }))

      if (adminLayer === 'phase') return { ...prev, wf_phases: reordered }
      if (adminLayer === 'hat') return { ...prev, hats: reordered }
      if (adminLayer === 'rule') return { ...prev, rules: reordered }
      return { ...prev, speech_templates: reordered }
    })
  }

  const togglePanel = (key: keyof typeof openPanels): void => {
    setOpenPanels((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const openAllPanels = (): void => {
    setOpenPanels({
      phase: true,
      hat: true,
      rule: true,
      speech: true,
      exception: true,
      patterns: true,
      admin: true,
    })
  }

  const closeAllPanels = (): void => {
    setOpenPanels({
      phase: false,
      hat: false,
      rule: false,
      speech: false,
      exception: false,
      patterns: false,
      admin: false,
    })
  }

  return (
    <div className="app-shell">
      <header className="state-panel">
        <div className="state-summary">
          <p className="state-label">4 Layer OS Selector</p>
          <h1 className="state-title">
            {currentPhase?.name ?? '未選択'} / {currentHat?.name ?? '未選択'} / {currentRule?.name ?? '未選択'} /{' '}
            {currentSpeech?.name ?? '未選択'}
          </h1>
          <p className="state-meta">最終起動: {formatDate(data.app_state.last_opened_at)}</p>
        </div>
        <div className="header-actions">
          <div className="action-group">
            <span className="group-label">ページ</span>
            <button
              className={`selector-button ${activePage === 'main' ? 'active' : ''}`}
              onClick={() => setActivePage('main')}
            >
              メイン
            </button>
            <button
              className={`selector-button ${activePage === 'completed' ? 'active' : ''}`}
              onClick={() => setActivePage('completed')}
            >
              完了タスク
            </button>
          </div>
          <div className="action-group">
            <span className="group-label">表示</span>
            <button className="ghost-button" onClick={openAllPanels}>
              一括で開く
            </button>
            <button className="ghost-button" onClick={closeAllPanels}>
              一括で閉じる
            </button>
          </div>
          <div className="action-group">
            <span className="group-label">データ</span>
            <button className="primary-button" onClick={saveNow}>
              保存
            </button>
            <button className="ghost-button" onClick={restoreFromBackup}>
              復元
            </button>
            <button className="ghost-button" onClick={restoreLegacy}>
              旧データ復旧
            </button>
          </div>
        </div>
      </header>

      <main className="content-grid">
        {activePage === 'completed' ? (
          <section className="card compact-card">
            <div className="card-headline">
              <h3>完了タスク一覧</h3>
              <span className="muted">{completedTasks.length}件</span>
            </div>
            {completedTasks.length > 0 ? (
              <div className="task-list">
                {completedTasks.map((task) => (
                  <div key={task.id} className="task-row">
                    <div className="task-row-main">
                      <div className="task-row-head">
                        <strong>{task.name}</strong>
                        <button className="ghost-button" onClick={() => toggleCompletedTaskExpand(task.id)}>
                          {expandedCompletedTaskIds.includes(task.id) ? '閉じる' : '開く'}
                        </button>
                      </div>
                      <span className="muted">
                        完了: {task.completed_at ? formatDate(task.completed_at) : '-'} / 区分: {task.scope} / 種別:{' '}
                        {task.task_type}
                        {task.scope === '既存'
                          ? ` / ルール: ${rules.find((rule) => rule.id === task.related_rule_id)?.name ?? '未設定'}`
                          : ''}
                      </span>
                      {expandedCompletedTaskIds.includes(task.id) && (
                        <>
                          <p className="task-detail-text">{task.done_criteria}</p>
                          <div className="task-meta">
                            <span className="muted">実行時間: {task.duration_minutes}分</span>
                            <span className="muted">記録: {formatDate(task.created_at)}</span>
                          </div>
                        </>
                      )}
                    </div>
                    <div className="task-actions">
                      <button className="ghost-button" onClick={() => restoreCompletedTask(task.id)}>
                        復旧
                      </button>
                      <button className="ghost-button" onClick={() => deleteTask(task.id)}>
                        削除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">完了タスクはありません。</p>
            )}
          </section>
        ) : (
          <>
        <section className="card compact-card">
          <div className="card-headline">
            <h3>タスクチケット</h3>
            <div className="inline-actions">
              <button className="ghost-button" onClick={() => setIsTaskPanelOpen((prev) => !prev)}>
                {isTaskPanelOpen ? '閉じる' : '開く'}
              </button>
              <button className="ghost-button" onClick={expandAllTasks}>
                タスク一括展開
              </button>
              <button className="ghost-button" onClick={collapseAllTasks}>
                タスク一括折りたたみ
              </button>
            </div>
          </div>
          {!isTaskPanelOpen && (
            <p className="muted">
              未完了 {activeTasks.length}件 / 完了 {completedTasks.length}件
            </p>
          )}
          {isTaskPanelOpen && (
            <>
              <label>
                <span>タスク名</span>
                <input
                  value={taskDraft.name}
                  onChange={(event) => setTaskDraft((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="例: 企画骨子の調整"
                />
              </label>
              <label>
                <span>区分</span>
                <select
                  value={taskDraft.scope}
                  onChange={(event) => {
                    const nextScope = event.target.value as TaskScope
                    setTaskDraft((prev) => ({
                      ...prev,
                      scope: nextScope,
                      related_rule_id: nextScope === '既存' ? prev.related_rule_id : null,
                    }))
                  }}
                >
                  {TASK_SCOPE_OPTIONS.map((scope) => (
                    <option key={scope} value={scope}>
                      {scope}
                    </option>
                  ))}
                </select>
              </label>
              {taskDraft.scope === '既存' ? (
                <label>
                  <span>該当ルールOSレイヤー</span>
                  <select
                    value={taskDraft.related_rule_id ?? ''}
                    onChange={(event) =>
                      setTaskDraft((prev) => ({
                        ...prev,
                        related_rule_id: event.target.value || null,
                      }))
                    }
                  >
                    <option value="">選択してください</option>
                    {rules.map((rule) => (
                      <option key={rule.id} value={rule.id}>
                        {rule.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="warning-text">
                  進行方法をInput/Output/Editで記載してsantaさんに進め方相談を行いましょう
                </p>
              )}
              <label>
                <span>完了条件</span>
                <textarea
                  className="task-done-criteria"
                  value={taskDraft.done_criteria}
                  onChange={(event) => setTaskDraft((prev) => ({ ...prev, done_criteria: event.target.value }))}
                  placeholder="例: BizOwnerと合意できる状態の骨子が完成。完了条件、進め方が不明確な場合には必ず相談する。"
                />
              </label>
              <label>
                <span>タスク種別</span>
                <select
                  value={taskDraft.task_type}
                  onChange={(event) =>
                    setTaskDraft((prev) => ({
                      ...prev,
                      task_type: event.target.value as TaskType,
                    }))
                  }
                >
                  {TASK_TYPE_OPTIONS.map((taskType) => (
                    <option key={taskType} value={taskType}>
                      {taskType}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>実行時間（分）</span>
                <input
                  type="number"
                  min={1}
                  value={taskDraft.duration_minutes || ''}
                  onChange={(event) =>
                    setTaskDraft((prev) => ({ ...prev, duration_minutes: Number(event.target.value) || 20 }))
                  }
                  placeholder="20"
                />
              </label>
              <button className="primary-button" onClick={requestCreateTask}>
                タスク記録
              </button>
            </>
          )}
          {pendingExecutionConfirm && (
            <div className="confirm-overlay" role="dialog" aria-modal="true">
              <div className="confirm-modal">
                <h4>「実行タスク」事前チェック</h4>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={executionChecks.priority}
                    onChange={(event) =>
                      setExecutionChecks((prev) => ({
                        ...prev,
                        priority: event.target.checked,
                      }))
                    }
                  />
                  <span>自分の優先タスクを差し置いてでもやるべきか</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={executionChecks.growth}
                    onChange={(event) =>
                      setExecutionChecks((prev) => ({
                        ...prev,
                        growth: event.target.checked,
                      }))
                    }
                  />
                  <span>他者の成長や成果を奪ってでもやるべきか</span>
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={executionChecks.debt}
                    onChange={(event) =>
                      setExecutionChecks((prev) => ({
                        ...prev,
                        debt: event.target.checked,
                      }))
                    }
                  />
                  <span>自分がやることで長期的な負債にならないか</span>
                </label>
                <div className="inline-actions">
                  <button className="ghost-button" onClick={() => setPendingExecutionConfirm(false)}>
                    キャンセル
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => {
                      if (!executionChecks.priority || !executionChecks.growth || !executionChecks.debt) {
                        setFeedback('「実行タスク」は3項目すべてにチェックが必要です。')
                        return
                      }
                      setPendingExecutionConfirm(false)
                      createTask()
                    }}
                  >
                    チェック完了して記録
                  </button>
                </div>
              </div>
            </div>
          )}
          {activeTasks.length > 0 && (
            <div className="task-list task-list-scroll">
              {activeTasks.map((task) => (
                <div
                  key={task.id}
                  className="task-row draggable-row"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move'
                    setDraggedTaskId(task.id)
                  }}
                  onDragOver={(event) => {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'move'
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (draggedTaskId !== null) reorderTasks(draggedTaskId, task.id)
                    setDraggedTaskId(null)
                  }}
                  onDragEnd={() => setDraggedTaskId(null)}
                >
                  <div className="task-row-main">
                    <div className="task-row-head">
                      <strong>{task.name}</strong>
                      <button className="ghost-button" onClick={() => toggleTaskExpand(task.id)}>
                        {expandedTaskIds.includes(task.id) ? '閉じる' : '開く'}
                      </button>
                    </div>
                    <span className="muted">
                      区分: {task.scope} / 種別: {task.task_type}
                      {task.scope === '既存'
                        ? ` / ルール: ${rules.find((rule) => rule.id === task.related_rule_id)?.name ?? '未設定'}`
                        : ''}
                    </span>
                    {expandedTaskIds.includes(task.id) && (
                      <>
                        <input
                          value={task.name}
                          onChange={(event) => updateTask(task.id, { name: event.target.value })}
                        />
                        <div className="task-meta">
                          <select
                            value={task.scope}
                            onChange={(event) => {
                              const scope = event.target.value as TaskScope
                              updateTask(task.id, {
                                scope,
                                related_rule_id: scope === '既存' ? task.related_rule_id : null,
                              })
                            }}
                          >
                            {TASK_SCOPE_OPTIONS.map((scope) => (
                              <option key={scope} value={scope}>
                                {scope}
                              </option>
                            ))}
                          </select>
                          {task.scope === '既存' ? (
                            <select
                              value={task.related_rule_id ?? ''}
                              onChange={(event) =>
                                updateTask(task.id, {
                                  related_rule_id: event.target.value || null,
                                })
                              }
                            >
                              <option value="">ルールOSを選択</option>
                              {rules.map((rule) => (
                                <option key={rule.id} value={rule.id}>
                                  {rule.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="muted">新規: Input/Output/Editを記載して相談</span>
                          )}
                        </div>
                        <textarea
                          className="task-done-criteria"
                          value={task.done_criteria}
                          onChange={(event) => updateTask(task.id, { done_criteria: event.target.value })}
                        />
                        <div className="task-meta">
                          <select
                            value={task.task_type}
                            onChange={(event) => updateTask(task.id, { task_type: event.target.value as TaskType })}
                          >
                            {TASK_TYPE_OPTIONS.map((taskType) => (
                              <option key={taskType} value={taskType}>
                                {taskType}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            value={task.duration_minutes || ''}
                            onChange={(event) =>
                              updateTask(task.id, { duration_minutes: Number(event.target.value) || 0 })
                            }
                          />
                          <span className="muted">記録: {formatDate(task.created_at)}</span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="task-actions">
                    <button className="primary-button" onClick={() => completeTask(task.id)}>
                      完了
                    </button>
                    <button className="ghost-button" onClick={() => deleteTask(task.id)}>
                      削除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeTasks.length === 0 && <p className="muted">未完了タスクはありません。</p>}
        </section>
        <section className="card compact-card">
          <div className="card-headline">
            <h3>現在地レイヤー</h3>
            <div className="inline-actions">
              <button className="ghost-button" onClick={() => updateSelection({ current_phase_id: null })}>
                解除
              </button>
              <button className="ghost-button" onClick={() => togglePanel('phase')}>
                {openPanels.phase ? '閉じる' : '開く'}
              </button>
            </div>
          </div>
          <div className="button-grid wf-grid">
            {wfPhases.map((phase) => (
              <button
                key={phase.id}
                className={`selector-button ${phase.id === currentPhase?.id ? 'active' : ''}`}
                onClick={() =>
                  updateSelection({
                    current_phase_id: currentPhase?.id === phase.id ? null : phase.id,
                  })
                }
              >
                {phase.name}
              </button>
            ))}
          </div>
          {openPanels.phase && currentPhase && (
            <textarea value={currentPhase.content} onChange={(e) => updateCurrentContent('phase', e.target.value)} />
          )}
        </section>

        <section className="card compact-card">
          <div className="card-headline">
            <h3>帽子OSレイヤー</h3>
            <div className="inline-actions">
              <button className="ghost-button" onClick={() => updateSelection({ current_hat_id: null })}>
                解除
              </button>
              <button className="ghost-button" onClick={() => togglePanel('hat')}>
                {openPanels.hat ? '閉じる' : '開く'}
              </button>
            </div>
          </div>
          <div className="button-grid two-col">
            {hats.map((hat) => (
              <button
                key={hat.id}
                className={`selector-button ${hat.id === currentHat?.id ? 'active' : ''}`}
                onClick={() =>
                  updateSelection({
                    current_hat_id: currentHat?.id === hat.id ? null : hat.id,
                  })
                }
              >
                {hat.name}
              </button>
            ))}
          </div>
          {openPanels.hat && currentHat && (
            <textarea value={currentHat.content} onChange={(e) => updateCurrentContent('hat', e.target.value)} />
          )}
        </section>

        <section className="card compact-card">
          <div className="card-headline">
            <h3>ルールOSレイヤー</h3>
            <div className="inline-actions">
              <button
                className="ghost-button"
                onClick={() =>
                  currentRule && copyText(currentRule.content, `ルール「${currentRule.name}」をコピーしました。`)
                }
              >
                コピー
              </button>
              <button className="ghost-button" onClick={() => updateSelection({ current_rule_id: null })}>
                解除
              </button>
              <button className="ghost-button" onClick={() => togglePanel('rule')}>
                {openPanels.rule ? '閉じる' : '開く'}
              </button>
            </div>
          </div>
          <div className="button-grid three-col">
            {rules.map((rule) => (
              <button
                key={rule.id}
                className={`selector-button ${rule.id === currentRule?.id ? 'active' : ''}`}
                onClick={() =>
                  updateSelection({
                    current_rule_id: currentRule?.id === rule.id ? null : rule.id,
                  })
                }
              >
                {rule.name}
              </button>
            ))}
          </div>

          {openPanels.rule && currentRule && (
            <textarea className="large-text" value={currentRule.content} onChange={(e) => updateCurrentContent('rule', e.target.value)} />
          )}

          {currentRule?.id === 'rule-exception' && (
            <div className="exception-block">
              <div className="card-headline mini-headline">
                <h4>例外チケット</h4>
                <button className="ghost-button" onClick={() => togglePanel('exception')}>
                  {openPanels.exception ? '閉じる' : '開く'}
                </button>
              </div>
              {openPanels.exception && (
                <div className="card-subsection">
                  <label>
                    <span>例外内容</span>
                    <textarea
                      value={ticketDraft.exception_content}
                      onChange={(e) => setTicketDraft((prev) => ({ ...prev, exception_content: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>理由（事実）</span>
                    <textarea value={ticketDraft.reason} onChange={(e) => setTicketDraft((prev) => ({ ...prev, reason: e.target.value }))} />
                  </label>
                  <label>
                    <span>リスク</span>
                    <textarea value={ticketDraft.risk} onChange={(e) => setTicketDraft((prev) => ({ ...prev, risk: e.target.value }))} />
                  </label>
                  <label>
                    <span>代替案</span>
                    <textarea
                      value={ticketDraft.alternatives}
                      onChange={(e) => setTicketDraft((prev) => ({ ...prev, alternatives: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>自分の判断案（A案）</span>
                    <textarea
                      value={ticketDraft.my_judgment}
                      onChange={(e) => setTicketDraft((prev) => ({ ...prev, my_judgment: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>上長に求める判断（Yes/No形式）</span>
                    <textarea
                      value={ticketDraft.requested_decision}
                      onChange={(e) => setTicketDraft((prev) => ({ ...prev, requested_decision: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>期限</span>
                    <input type="date" value={ticketDraft.due_date} onChange={(e) => setTicketDraft((prev) => ({ ...prev, due_date: e.target.value }))} />
                  </label>
                  <label>
                    <span>関連リンク（任意）</span>
                    <textarea
                      value={ticketDraft.related_links}
                      onChange={(e) => setTicketDraft((prev) => ({ ...prev, related_links: e.target.value }))}
                    />
                  </label>
                  <button className="primary-button" onClick={createTicket}>
                    チケット保存
                  </button>

                  <div className="ticket-filter-row">
                    <select value={filters.status} onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value as TicketFilters['status'] }))}>
                      <option value="All">All</option>
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    <input placeholder="検索" value={filters.keyword} onChange={(e) => setFilters((prev) => ({ ...prev, keyword: e.target.value }))} />
                  </div>

                  <div className="ticket-list">
                    {filteredTickets.map((ticket) => (
                      <button
                        key={ticket.id}
                        className={`ticket-row ${selectedTicket?.id === ticket.id ? 'selected' : ''}`}
                        onClick={() => setSelectedTicketId(ticket.id)}
                      >
                        <strong>{ticket.title}</strong>
                        <span>
                          {ticket.status} / 期限: {ticket.fields.due_date || '未設定'}
                        </span>
                      </button>
                    ))}
                  </div>

                  {selectedTicket && (
                    <div className="ticket-detail">
                      <p>
                        <strong>作成:</strong> {formatDate(selectedTicket.created_at)}
                      </p>
                      <select
                        value={selectedTicket.status}
                        onChange={(e) => handleStatusChange(selectedTicket, e.target.value as TicketStatus)}
                      >
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                      <label>
                        <span>標準化候補（学び）</span>
                        <textarea
                          value={selectedTicket.standardization_notes}
                          onChange={(e) =>
                            updateTicket(selectedTicket.id, (ticket) => ({
                              ...ticket,
                              standardization_notes: e.target.value,
                            }))
                          }
                        />
                      </label>
                      {missingForSelected.length > 0 && (
                        <p className="warning-text">Executing不可: {missingForSelected.join(' / ')}</p>
                      )}
                      <div className="inline-actions">
                        <button className="ghost-button" onClick={() => copyApprovalText(selectedTicket)}>
                          承認文コピー
                        </button>
                        <button className="ghost-button" onClick={() => registerPattern(selectedTicket)}>
                          パターン記録
                        </button>
                        <button className="ghost-button" onClick={() => deleteTicket(selectedTicket.id)}>
                          削除
                        </button>
                      </div>
                    </div>
                  )}

                  {approvalText && <pre>{approvalText}</pre>}
                </div>
              )}

              <div className="card-headline mini-headline">
                <h4>イレギュラーパターン蓄積</h4>
                <button className="ghost-button" onClick={() => togglePanel('patterns')}>
                  {openPanels.patterns ? '閉じる' : '開く'}
                </button>
              </div>
              {openPanels.patterns && (
                <div className="pattern-list">
                  {patternRanking.map((pattern) => (
                    <div key={pattern.id} className="pattern-row">
                      <p>
                        <strong>{pattern.name}</strong> ({pattern.hit_count}件)
                      </p>
                      <p>再発要因: {pattern.root_cause}</p>
                      <p>再発防止: {pattern.prevention}</p>
                      <p>還元先: {pattern.return_to_os}</p>
                    </div>
                  ))}
                  {patternRanking.length === 0 && <p className="muted">まだ記録がありません。</p>}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card compact-card">
          <div className="card-headline">
            <h3>話法レイヤー</h3>
            <div className="inline-actions">
              <button
                className="ghost-button"
                onClick={() =>
                  currentSpeech && copyText(currentSpeech.content, `話法「${currentSpeech.name}」をコピーしました。`)
                }
              >
                コピー
              </button>
              <button className="ghost-button" onClick={() => updateSelection({ current_speech_id: null })}>
                解除
              </button>
              <button className="ghost-button" onClick={() => togglePanel('speech')}>
                {openPanels.speech ? '閉じる' : '開く'}
              </button>
            </div>
          </div>
          <div className="button-grid two-col">
            {speechTemplates.map((template) => (
              <button
                key={template.id}
                className={`selector-button ${template.id === currentSpeech?.id ? 'active' : ''}`}
                onClick={() =>
                  updateSelection({
                    current_speech_id: currentSpeech?.id === template.id ? null : template.id,
                  })
                }
              >
                {template.name}
              </button>
            ))}
          </div>
          {openPanels.speech && currentSpeech && (
            <textarea value={currentSpeech.content} onChange={(e) => updateCurrentContent('speech', e.target.value)} />
          )}
        </section>

        <section className="card compact-card">
          <div className="card-headline">
            <h3>管理画面</h3>
            <div className="inline-actions">
              <button className="ghost-button" onClick={exportJsonFile}>
                JSONファイル出力
              </button>
              <button className="ghost-button" onClick={exportJson}>
                JSONコピー
              </button>
              <button className="ghost-button" onClick={exportMarkdown}>
                Markdown出力
              </button>
              <button className="ghost-button" onClick={openImport}>
                インポート
              </button>
              <button className="ghost-button" onClick={() => togglePanel('admin')}>
                {openPanels.admin ? '閉じる' : '開く'}
              </button>
              <button className="ghost-button" onClick={resetAll}>
                初期化
              </button>
            </div>
          </div>
          {openPanels.admin && (
            <div className="admin-panel">
              <div className="button-grid four-col">
                <button className={`selector-button ${adminLayer === 'phase' ? 'active' : ''}`} onClick={() => setAdminLayer('phase')}>
                  WF
                </button>
                <button className={`selector-button ${adminLayer === 'hat' ? 'active' : ''}`} onClick={() => setAdminLayer('hat')}>
                  帽子
                </button>
                <button className={`selector-button ${adminLayer === 'rule' ? 'active' : ''}`} onClick={() => setAdminLayer('rule')}>
                  ルール
                </button>
                <button className={`selector-button ${adminLayer === 'speech' ? 'active' : ''}`} onClick={() => setAdminLayer('speech')}>
                  話法
                </button>
              </div>

              <div className="admin-list">
                {adminItems.map((item) => (
                  <button
                    key={item.id}
                    className={`ticket-row draggable-row ${adminItem?.id === item.id ? 'selected' : ''}`}
                    onClick={() => setAdminItemId(item.id)}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      setDraggedAdminId(item.id)
                    }}
                    onDragOver={(event) => {
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'move'
                    }}
                    onDrop={(event) => {
                      event.preventDefault()
                      if (draggedAdminId) reorderAdminItems(draggedAdminId, item.id)
                      setDraggedAdminId(null)
                    }}
                    onDragEnd={() => setDraggedAdminId(null)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>

              {adminItem && (
                <div className="form-stack">
                  <label>
                    <span>ボタン名</span>
                    <input value={adminItem.name} onChange={(e) => updateAdminItem('name', e.target.value)} />
                  </label>
                  <label>
                    <span>コンテンツ</span>
                    <textarea className="large-text" value={adminItem.content} onChange={(e) => updateAdminItem('content', e.target.value)} />
                  </label>
                  <div className="inline-actions">
                    <button className="ghost-button" onClick={addAdminItem}>
                      追加
                    </button>
                    <button className="ghost-button" onClick={deleteAdminItem}>
                      削除
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {isImportOpen && (
            <div className="card-subsection">
              <label>
                <span>JSONを貼り付け（フルバックアップ形式）</span>
                <textarea
                  className="large-text"
                  value={importText}
                  onChange={(event) => setImportText(event.target.value)}
                  placeholder="ここにJSONを貼り付け"
                />
              </label>
              <div className="inline-actions">
                <label className="ghost-button file-input-button">
                  JSONファイル読み込み
                  <input type="file" accept=".json,.jsonc,application/json,text/plain" onChange={handleImportFile} />
                </label>
                <button className="primary-button" onClick={applyImport}>
                  インポート実行
                </button>
                <button className="ghost-button" onClick={() => setIsImportOpen(false)}>
                  閉じる
                </button>
              </div>
            </div>
          )}
        </section>
          </>
        )}
      </main>

      <footer className="footer-panel">
        <p>{feedback || '変更は自動保存されます。'}</p>
        <p>
          {isDirty ? '未保存の変更あり' : `最終保存: ${lastSavedAt ? formatDate(lastSavedAt) : '未保存'}`} / 履歴:
          {data.selection_history.length}件
        </p>
      </footer>
    </div>
  )
}

export default App
