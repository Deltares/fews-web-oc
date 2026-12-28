import { getManualFilters, getSystemFilters } from '@/lib/log'
import {
  ForecasterNoteGroup,
  LogDisplayLogsFilter,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import { refDebounced } from '@vueuse/core'
import { computed, MaybeRefOrGetter, toRaw, toValue } from 'vue'

export function useLogFilters(
  // Undefined as long as it is not known what to ask for
  baseFilters: MaybeRefOrGetter<LogDisplayLogsFilter | undefined>,
  noteGroup: MaybeRefOrGetter<ForecasterNoteGroup | undefined>,
  logDisplay: MaybeRefOrGetter<LogsDisplay | undefined>,
) {
  const manualFilters = computed(() => {
    const _noteGroup = toValue(noteGroup)
    const _baseFilters = toValue(baseFilters)

    const manualEventCodeId = _noteGroup?.note.eventCodeId
    return manualEventCodeId && _baseFilters
      ? getManualFilters(_baseFilters, manualEventCodeId)
      : []
  })

  const systemFilters = computed(() => {
    const _logDisplay = toValue(logDisplay)
    const _baseFilters = toValue(baseFilters)

    const systemLogSettings = _logDisplay?.systemLog
    return systemLogSettings && _baseFilters
      ? getSystemFilters(_baseFilters, systemLogSettings)
      : []
  })

  // To keep requests in sync between manual and system logs
  const filters = computed(() => {
    const _logDisplay = toValue(logDisplay)

    const hasManual = _logDisplay?.manualLog
    const hasSystem = _logDisplay?.systemLog
    if (
      (hasManual && !manualFilters.value.length) ||
      (hasSystem && !systemFilters.value.length)
    ) {
      return {
        manual: [],
        system: [],
      }
    }

    return {
      manual: manualFilters.value,
      system: systemFilters.value,
    }
  })

  const requestDebounce = 500
  const debouncedFilters = refDebounced(filters, requestDebounce)
  // Changed filters that are not asked for yet. The debounced ref holds them
  // as a reactive proxy
  const isPending = computed(
    () => toRaw(debouncedFilters.value) !== filters.value,
  )

  return {
    manualFilters,
    systemFilters,
    debouncedFilters,
    isPending,
  }
}
