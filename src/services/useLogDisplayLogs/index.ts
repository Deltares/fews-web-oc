import { toDisplayDateTime } from '@/lib/date/timeZone'
import { cleanTaskRunId, type LogMessage } from '@/lib/log'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  type LogDisplayLogsFilter,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import type { MaybeRefOrGetter } from 'vue'
import { computed, ref, shallowRef, toValue, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { systemTimeAuthority } from '@/services/system-time'

type DateSeparatorItem = {
  type: 'dateSeparator'
  date: string
}

type GroupedLogItem = {
  type: 'logItem'
  logs: LogMessage[]
}

export type VirtualScrollItem = DateSeparatorItem | GroupedLogItem

/** With what it is: the same for its row after a refresh */
export type LogListItem = VirtualScrollItem & { key: string }

// The day in the display time zone, as yyyy-MM-dd
function getDateString(entryTime: string): string {
  return toDisplayDateTime(new Date(entryTime)).toISODate() ?? ''
}

function groupByTaskRunId(logs: LogMessage[]): LogListItem[] {
  const logsByDate: Record<string, LogMessage[]> = {}

  logs.forEach((log) => {
    const dateStr = getDateString(log.entryTime)
    if (!logsByDate[dateStr]) {
      logsByDate[dateStr] = []
    }
    logsByDate[dateStr].push(log)
  })

  const result: LogListItem[] = []
  const sortedDates = Object.keys(logsByDate).sort((a, b) => b.localeCompare(a))

  sortedDates.forEach((date) => {
    result.push({
      type: 'dateSeparator',
      key: date,
      date,
    })

    const logsForDate = logsByDate[date]
    const groupedByTaskId = logsForDate.reduce(
      (grouped, log) => {
        const taskRunId =
          log.type === 'system'
            ? log.taskRunId
            : `${log.taskRunId}-${log.id}-${log.user}`

        if (!grouped[taskRunId]) {
          grouped[taskRunId] = []
        }

        grouped[taskRunId].push(log)
        return grouped
      },
      {} as Record<string, LogMessage[]>,
    )

    Object.entries(groupedByTaskId).forEach(([id, taskRunLogs]) => {
      result.push({
        type: 'logItem',
        // A run of several days has a row on each of them
        key: `${date} ${id}`,
        logs: taskRunLogs,
      })
    })
  })

  return result
}

export function useLogDisplayLogs(
  baseUrl: string,
  filters: MaybeRefOrGetter<{
    manual: LogDisplayLogsFilter[]
    system: LogDisplayLogsFilter[]
  }>,
  customFilter?: (log: LogMessage) => boolean,
  reverseOrder: MaybeRefOrGetter<boolean> = false,
) {
  const systemLogMessages = shallowRef<LogMessage[]>([])
  const manualLogMessages = shallowRef<LogMessage[]>([])
  const { t } = useI18n()

  const manualIsLoading = ref(false)
  const systemIsLoading = ref(false)
  const error = shallowRef<string>()
  const lastUpdatedTimestamp = ref<number | null>(null)

  const logMessages = computed(() => {
    if (
      (manualIsLoading.value || systemIsLoading.value) &&
      manualLogMessages.value.length === 0 &&
      systemLogMessages.value.length === 0
    ) {
      return []
    }
    const _reverseOrder = toValue(reverseOrder)
    const combinedLogs = [
      ...manualLogMessages.value,
      ...systemLogMessages.value,
    ]
    return _reverseOrder
      ? combinedLogs.toSorted((a, b) => a.entryTime.localeCompare(b.entryTime))
      : combinedLogs.toSorted((a, b) => b.entryTime.localeCompare(a.entryTime))
  })

  const isLoading = computed(
    () => manualIsLoading.value || systemIsLoading.value,
  )

  // Only the answer of the last request counts
  let manualRequest = 0
  async function loadManualLogDisplayLogs() {
    const request = ++manualRequest
    manualIsLoading.value = true

    try {
      const provider = new PiWebserviceProvider(baseUrl, {
        transformRequestFn: createTransformRequestFn(),
      })

      const _filters = toValue(filters).manual

      const fetchLogsForFilter = async (filter: LogDisplayLogsFilter) => {
        const response = await provider.getLogDisplayLogs(filter)
        if (!response) throw new Error('LogDisplayLogs response is undefined')

        const logs =
          response.logs?.map((log) => ({
            ...log,
            type: filter.logType ?? 'manual',
            taskRunId: cleanTaskRunId(log.taskRunId),
            user: log.user || t('logDisplay.manual.anonymousUser'),
          })) ?? []

        return logs
      }

      const logPromises = _filters.map(fetchLogsForFilter)
      const newLogs = await Promise.all(logPromises)
      if (request !== manualRequest) return

      lastUpdatedTimestamp.value = systemTimeAuthority.now().getTime()
      manualLogMessages.value = newLogs.flat()
    } catch {
      if (request !== manualRequest) return
      error.value = 'Error loading logDisplayLogs'
      manualLogMessages.value = []
    } finally {
      if (request === manualRequest) manualIsLoading.value = false
    }
  }

  // Only the answer of the last request counts
  let systemRequest = 0
  async function loadSystemLogDisplayLogs() {
    const request = ++systemRequest
    systemIsLoading.value = true

    try {
      const provider = new PiWebserviceProvider(baseUrl, {
        transformRequestFn: createTransformRequestFn(),
      })

      const _filters = toValue(filters).system

      const fetchLogsForFilter = async (filter: LogDisplayLogsFilter) => {
        const response = await provider.getLogDisplayLogs(filter)
        if (!response) throw new Error('LogDisplayLogs response is undefined')

        const logs =
          response.logs?.map((log) => ({
            ...log,
            type: filter.logType ?? 'system',
            taskRunId: cleanTaskRunId(log.taskRunId),
          })) ?? []

        return logs
      }

      const logPromises = _filters.map(fetchLogsForFilter)
      const newLogs = await Promise.all(logPromises)
      if (request !== systemRequest) return

      lastUpdatedTimestamp.value = systemTimeAuthority.now().getTime()
      systemLogMessages.value = newLogs.flat()
    } catch {
      if (request !== systemRequest) return
      error.value = 'Error loading logDisplayLogs'
      systemLogMessages.value = []
    } finally {
      if (request === systemRequest) systemIsLoading.value = false
    }
  }

  const filteredLogMessages = computed(() => {
    // Filter log messages based on selected levels, types, search text, task runs, and workflows
    // We filter in two passes: first we find which taskRuns have any logs that match the filter criteria
    // and then we filter the log messages based on those taskRuns to include context.
    const filteredTaskRunIds = new Set<string>()

    logMessages.value
      .filter((log) => (customFilter ? customFilter(log) : true))
      .forEach((log) => filteredTaskRunIds.add(log.taskRunId))

    return logMessages.value.filter(
      (log) =>
        (customFilter ? customFilter(log) : true) ||
        (log.type === 'system' && filteredTaskRunIds.has(log.taskRunId)),
    )
  })

  const groupedByTaskRunId = computed(() => {
    return groupByTaskRunId(filteredLogMessages.value)
  })

  watchEffect(loadManualLogDisplayLogs)
  watchEffect(loadSystemLogDisplayLogs)

  return {
    logMessages,
    filteredLogMessages,
    groupedByTaskRunId,
    lastUpdatedTimestamp,
    isLoading,
    error,
  }
}
