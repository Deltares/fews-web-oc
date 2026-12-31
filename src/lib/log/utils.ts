import type {
  LogDisplayDisseminationAction,
  LogDisplayLogsFilter,
  LogDisplaySystemLog,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import {
  logLevels,
  type LogLevel,
  type LogMessage,
  type LogType,
} from './types'
import { WorkflowItem } from '../workflows'
import { TaskRun } from '@/lib/taskruns'
import { hasEqualIdentity } from '@/lib/auth/identityEquality'

export function cleanTaskRunId(taskRunId: string): string {
  // Log responses can append a sentinel to the task-run ID.
  return taskRunId.replace(/ -1$/, '')
}

function getTitleForLog(
  log: LogMessage,
  taskRuns: TaskRun[],
  workflows: WorkflowItem[],
) {
  const workflowId = taskRuns.find(
    (taskRun) => taskRun.taskRunId === log.taskRunId,
  )?.workflowId

  const workflow = workflowId
    ? workflows.find((w) => w.id === workflowId)
    : undefined
  return workflow?.name ?? getAuthor(log)
}

export function filterLog(
  log: LogMessage,
  levels: LogLevel[],
  logTypes: LogType[],
  search: string | undefined,
  taskRuns: TaskRun[],
  workflows: WorkflowItem[],
): boolean {
  switch (log.type) {
    case 'system':
      if (levels.length > 0 && !levels.includes(log.level)) return false
      break
    case 'manual':
      {
        const level = logToLevel(log)
        if (levels.length > 0 && !levels.includes(level)) return false
      }
      break
  }

  if (logTypes.length > 0 && !logTypes.includes(log.type)) return false

  const user = log.user?.toLowerCase()
  const eventCode = log.code?.toLowerCase()
  const text = log.text.toLowerCase()
  const searchText = search?.toLowerCase()
  const taskRunId = log.taskRunId?.toLowerCase()
  const taskRun = taskRuns.find((tr) => tr.taskRunId === log.taskRunId)
  const taskRunUser = taskRun?.userId?.toLowerCase()
  const title = getTitleForLog(log, taskRuns, workflows)?.toLowerCase()
  return (
    (!searchText ||
      user?.includes(searchText) ||
      eventCode?.includes(searchText) ||
      text.includes(searchText) ||
      taskRunId?.includes(searchText) ||
      title?.includes(searchText) ||
      taskRunUser?.includes(searchText)) ??
    false
  )
}

export function logToColor(log: LogMessage) {
  return levelToColor(log.level)
}

export function logToUserIcon(log: LogMessage) {
  switch (log.type) {
    case 'system':
      return 'mdi-robot'
    case 'manual':
      return 'mdi-account'
  }
}

/**
 * The name of a level. FEWS can send a level that the Web OC does not know,
 * such as DEBUG: that one is its own name.
 */
export function levelToTitle(
  level: LogLevel,
  translate: (key: string) => string,
): string {
  return logLevels.includes(level)
    ? translate(`logDisplay.level.${level}`)
    : level
}

/**
 * The level of a message as it is shown and filtered: in manual messages ERROR
 * is CRITICAL.
 */
export function logToLevel(log: LogMessage): LogLevel {
  return log.type === 'manual' && log.level === 'ERROR' ? 'CRITICAL' : log.level
}

export function logToIcon(log: LogMessage) {
  const icon = levelToIcon(logToLevel(log))
  return log.eventAcknowledged ? `${icon}-outline` : icon
}

export function levelToIcon(level: LogLevel) {
  switch (level) {
    case 'INFO':
      return 'mdi-information'
    case 'WARN':
      return 'mdi-alert'
    case 'ERROR':
      return 'mdi-alert-octagon'
    case 'CRITICAL':
      return 'mdi-alert-rhombus'
    default:
      return 'mdi-help-circle'
  }
}

export function levelToColor(level: LogLevel) {
  switch (level) {
    case 'INFO':
      return 'info'
    case 'WARN':
      return 'warning'
    case 'CRITICAL':
    case 'ERROR':
      return 'error'
    default:
      return 'muted'
  }
}

export function logToRoute(log: LogMessage) {
  return {
    name: 'TopologyDisplay',
    params: { nodeId: log.topologyNodeId },
  }
}

const routeTokenRegex = /\[\[route:(.+?)\]\]/g

export type LogTextSegment =
  | { type: 'text'; text: string }
  | { type: 'route'; to: string; label: string }

export function createRouteToken(routePath: string) {
  return `[[route:${routePath}]]`
}

export function parseLogTextSegments(text: string): LogTextSegment[] {
  const segments: LogTextSegment[] = []
  let lastIndex = 0

  for (const match of text.matchAll(routeTokenRegex)) {
    const token = match[0]
    const routePath = match[1]?.trim()
    const matchIndex = match.index ?? -1

    if (matchIndex < 0 || !routePath) continue

    if (matchIndex > lastIndex) {
      segments.push({
        type: 'text',
        text: text.slice(lastIndex, matchIndex),
      })
    }

    segments.push({
      type: 'route',
      to: routePath,
      label: routePath,
    })

    lastIndex = matchIndex + token.length
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      text: text.slice(lastIndex),
    })
  }

  if (segments.length === 0) {
    return [{ type: 'text', text }]
  }

  return segments
}

/** Who wrote a message, as it is shown: with "You" for the current user */
export function logToUser(
  log: LogMessage,
  userName: string,
  translate: (key: string) => string,
) {
  return isLogMessageByCurrentUser(log, userName)
    ? translate('logDisplay.you')
    : getAuthor(log)
}

function getAuthor(log: LogMessage) {
  return log.type === 'system' ? log.code : log.user
}

export function logToUserColor(log: LogMessage, userName: string, opacity = 1) {
  // The same colour in every language
  const user = isLogMessageByCurrentUser(log, userName) ? 'You' : getAuthor(log)
  return nameToNiceColor(user ?? '', opacity)
}

export function isLogMessageByCurrentUser(log: LogMessage, userName: string) {
  if (log.type === 'system') return false
  if (log.user === undefined) return false
  return hasEqualIdentity(log.user, userName)
}

export function logToActions(
  log: LogMessage,
  disseminationActions: LogDisplayDisseminationAction[],
) {
  const actions = disseminationActions.filter((action) => {
    if (action.manualLog && log.type === 'manual') return true
    if (action.systemLog && log.type === 'system') return true
    return false
  })

  return actions
}

export function canOpenTaskRunLogs(logDisplay?: LogsDisplay): boolean {
  return Boolean(logDisplay?.systemLog)
}

export function getManualFilters(
  baseFilter: LogDisplayLogsFilter,
  eventCode: string,
): LogDisplayLogsFilter[] {
  return [
    {
      ...baseFilter,
      logType: 'manual',
      level: 'INFO',
      eventCode: eventCode,
    },
  ]
}

export function getSystemFilters(
  baseFilter: LogDisplayLogsFilter,
  settings: LogDisplaySystemLog,
): LogDisplayLogsFilter[] {
  const logLevelFilter: LogDisplayLogsFilter = {
    ...baseFilter,
    logType: 'system',
    level: settings.logLevel,
  }
  const codeFilters: LogDisplayLogsFilter[] =
    settings.eventCodes?.map((eventCode) => ({
      ...baseFilter,
      logType: 'system',
      eventCode,
    })) ?? []

  if (logLevelFilter.level) {
    return [logLevelFilter, ...codeFilters]
  } else {
    return codeFilters
  }
}

export function toTitleCase(str: string) {
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase(),
  )
}

const niceColors = [
  '#E57373',
  '#F06292',
  '#BA68C8',
  '#9575CD',
  '#7986CB',
  '#64B5F6',
  '#4FC3F7',
  '#4DB6AC',
  '#81C784',
  '#AED581',
  '#FF8A65',
  '#D4E157',
  '#FFEE58',
  '#FFCA28',
  '#FFA726',
  '#FF7043',
  '#8D6E63',
  '#BDBDBD',
  '#78909C',
  '#FF5252',
  '#E040FB',
  '#7C4DFF',
  '#536DFE',
  '#448AFF',
  '#40C4FF',
  '#18FFFF',
  '#69F0AE',
  '#00E676',
  '#76FF03',
  '#C6FF00',
  '#FFEA00',
  '#FFC400',
  '#FF9100',
  '#FF3D00',
  '#DD2C00',
  '#3E2723',
  '#212121',
  '#263238',
  '#00BFA5',
  '#1DE9B6',
  '#00E5FF',
  '#2979FF',
  '#651FFF',
  '#D500F9',
  '#C51162',
  '#AA00FF',
  '#6200EA',
  '#2962FF',
  '#304FFE',
  '#0091EA',
]

function nameToNiceColor(name: string, opacity: number) {
  let hash = 0
  for (const char of name) {
    hash = (char.codePointAt(0) ?? 0) + ((hash << 5) - hash)
  }
  const index = Math.abs(hash) % niceColors.length
  const alphaHex = Math.round(Math.min(Math.max(opacity, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase()
  return `${niceColors[index]}${alphaHex}`
}

export function getLogDisseminationKey(
  log: LogMessage,
  dissemination: LogDisplayDisseminationAction,
) {
  return `${log.taskRunId}-${log.entryTime}-${log.text.length}-${dissemination.id}`
}
