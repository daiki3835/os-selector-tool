import { createDefaultData } from '../data/defaults'
import type { AppData } from '../types'

const STORAGE_KEY = 'os_selector_tool_data_v4'
const BACKUP_KEY = 'os_selector_tool_data_v4_backup'
export const LEGACY_KEYS = ['os_selector_tool_data_v3', 'os_selector_tool_data_v2', 'os_selector_tool_data_v1']

export const restoreFromLegacy = (): AppData | null => {
  for (const legacyKey of LEGACY_KEYS) {
    const legacyRaw = window.localStorage.getItem(legacyKey)
    if (!legacyRaw) continue
    try {
      const legacyParsed: unknown = JSON.parse(legacyRaw)
      if (!isAppData(legacyParsed)) continue
      const merged = mergeWithDefaults(legacyParsed)
      saveAppData(merged)
      return merged
    } catch {
      continue
    }
  }
  return null
}

const now = () => new Date().toISOString()

const normalizeLoadedTask = (task: any, index: number) => ({
  ...task,
  scope: task?.scope === '既存' ? '既存' : '新規',
  related_rule_id: task?.related_rule_id ?? null,
  task_type:
    task?.task_type === '実行' ||
    task?.task_type === 'パス回し' ||
    task?.task_type === 'MTG準備' ||
    task?.task_type === '調査'
      ? task.task_type
      : '実行',
  duration_minutes: typeof task?.duration_minutes === 'number' && task.duration_minutes > 0 ? task.duration_minutes : 20,
  completed_at: typeof task?.completed_at === 'string' ? task.completed_at : null,
  order: typeof task?.order === 'number' ? task.order : index + 1,
  updated_at: task?.updated_at || task?.created_at || now(),
})

const isAppData = (value: unknown): value is AppData => {
  if (!value || typeof value !== 'object') return false
  const raw = value as Partial<AppData>
  return (
    Array.isArray(raw.wf_phases) &&
    Array.isArray(raw.hats) &&
    Array.isArray(raw.rules) &&
    Array.isArray(raw.speech_templates) &&
    Array.isArray(raw.exception_patterns) &&
    (Array.isArray(raw.tasks) || raw.tasks === undefined) &&
    Array.isArray(raw.tickets) &&
    Array.isArray(raw.selection_history) &&
    typeof raw.next_ticket_id === 'number' &&
    typeof raw.next_history_id === 'number' &&
    typeof raw.next_pattern_id === 'number' &&
    (typeof raw.next_task_id === 'number' || raw.next_task_id === undefined) &&
    !!raw.app_state
  )
}

const mergeWithDefaults = (loaded: AppData): AppData => {
  const defaults = createDefaultData()

  const fallbackPhaseId = loaded.wf_phases[0]?.id ?? defaults.app_state.current_phase_id
  const fallbackHatId = loaded.hats[0]?.id ?? defaults.app_state.current_hat_id
  const fallbackRuleId = loaded.rules[0]?.id ?? defaults.app_state.current_rule_id
  const fallbackSpeechId = loaded.speech_templates[0]?.id ?? defaults.app_state.current_speech_id

  return {
    ...defaults,
    ...loaded,
    tasks: (loaded.tasks ?? []).map((task, index) => normalizeLoadedTask(task, index)),
    app_state: {
      ...defaults.app_state,
      ...loaded.app_state,
      current_phase_id:
        loaded.app_state.current_phase_id !== undefined ? loaded.app_state.current_phase_id : fallbackPhaseId,
      current_hat_id: loaded.app_state.current_hat_id !== undefined ? loaded.app_state.current_hat_id : fallbackHatId,
      current_rule_id:
        loaded.app_state.current_rule_id !== undefined ? loaded.app_state.current_rule_id : fallbackRuleId,
      current_speech_id:
        loaded.app_state.current_speech_id !== undefined ? loaded.app_state.current_speech_id : fallbackSpeechId,
      last_opened_at: loaded.app_state.last_opened_at || now(),
    },
  }
}

export const loadAppData = (): AppData => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const restored = restoreFromLegacy()
      if (restored) return restored

      const defaults = createDefaultData()
      saveAppData(defaults)
      return defaults
    }

    const parsed: unknown = JSON.parse(raw)
    if (!isAppData(parsed)) {
      const defaults = createDefaultData()
      saveAppData(defaults)
      return defaults
    }

    return mergeWithDefaults(parsed)
  } catch (error) {
    console.error('データ読み込みに失敗しました。初期データを利用します。', error)
    const defaults = createDefaultData()
    saveAppData(defaults)
    return defaults
  }
}

export const saveAppData = (data: AppData): void => {
  const snapshot: AppData = {
    ...data,
    updated_at: now(),
  }

  try {
    const current = window.localStorage.getItem(STORAGE_KEY)
    if (current) {
      window.localStorage.setItem(BACKUP_KEY, current)
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch (error) {
    console.error('データ保存に失敗しました。', error)
  }
}

export const loadBackupData = (): AppData | null => {
  try {
    const raw = window.localStorage.getItem(BACKUP_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isAppData(parsed) ? mergeWithDefaults(parsed) : null
  } catch (error) {
    console.error('バックアップ読み込みに失敗しました。', error)
    return null
  }
}
