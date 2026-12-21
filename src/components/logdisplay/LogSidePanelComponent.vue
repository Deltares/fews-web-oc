<template>
  <div ref="searchBar" class="tw:flex tw:items-center tw:w-full tw:shrink-0">
    <div
      v-if="!isSearchVisible"
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2 tw:w-full"
    >
      <UiIconButton
        @click="toggleSearch"
        size="sm"
        tooltip
        icon="mdi-magnify"
        label="Search"
      />
      <LogTypeFilter
        v-if="manualFilters.length && systemFilters.length"
        v-model="selectedLogTypes"
      />
      <UiSpacer />
      <PeriodFilterControl
        v-model="period"
        :type="onlyManualLogs ? 'onlyLong' : 'onlyShort'"
      />
    </div>
    <UiTextField
      v-else
      v-model="search"
      aria-label="Search logs"
      placeholder="Search"
      clearable
      class="tw:px-1 tw:py-1"
      @keydown.esc="toggleSearch"
    >
      <template #prefix>
        <UiIconButton
          icon="mdi-arrow-left"
          size="sm"
          label="Close search"
          @click="toggleSearch"
        />
      </template>
    </UiTextField>
  </div>
  <div class="tw:relative tw:flex tw:flex-1 tw:overflow-y-auto">
    <div
      class="log-level-filter-overlay tw:flex tw:w-full tw:justify-center tw:py-2"
      :class="{ hidden: shouldHideFilter && !isSearchVisible }"
      @mouseenter="handleFilterMouseEnter"
      @mouseleave="scheduleHideFilter"
    >
      <UiSheet>
        <LogLevelFilter v-model="selectedLevels" />
      </UiSheet>
    </div>
    <UiVirtualList
      ref="virtualScroll"
      class="tw:w-full tw:px-1 tw:pb-1"
      :items="groupedByTaskRunId"
      :item-height="50"
      @scroll="scheduleHideFilter"
    >
      <template #default="{ item }">
        <DateSeparator v-if="item.type === 'dateSeparator'" :date="item.date" />
        <LogItem
          v-else-if="item.type === 'logItem'"
          :logs="item.logs"
          :taskRuns="taskRuns"
          :disseminations="disseminations"
          :disseminationStatus="disseminationStatus"
          :userName="preferredUsername"
          :noteGroup="noteGroup"
          @disseminate-log="disseminateLog"
          @delete-log="deleteLog"
          @edit-log="editLog"
          @acknowledge-log="acknowledgeLog"
          @unacknowledge-log="unacknowledgeLog"
        />
      </template>
    </UiVirtualList>
  </div>
  <div v-if="noteGroup" class="tw:p-2">
    <NewLogMessage :noteGroup="noteGroup" @newNote="refreshLogs" />
  </div>
  <UiDivider />
  <UiFooter>
    <div class="tw:truncate tw:text-muted">
      Last updated: {{ lastUpdatedString }}
    </div>
    <UiSpacer />
    <UiIconButton
      icon="mdi-refresh"
      variant="text"
      :loading="isLoading"
      @click="refreshLogs()"
      size="sm"
      tooltip
      label="Refresh"
    />
  </UiFooter>
</template>

<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiSheet from '@/components/ui/card/UiSheet.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiFooter from '@/components/ui/layout/UiFooter.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { toDisplayLocaleString } from '@/lib/date/timeZone'
import { computed, nextTick, ref } from 'vue'
import LogItem from '@/components/logdisplay/LogItem.vue'
import LogLevelFilter from '@/components/logdisplay/LogLevelFilter.vue'
import LogTypeFilter from '@/components/logdisplay/LogTypeFilter.vue'
import DateSeparator from '@/components/logdisplay/DateSeparator.vue'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'
import NewLogMessage from '@/components/logdisplay/NewLogMessage.vue'

import { refDebounced } from '@vueuse/core'
import { configManager } from '@/services/application-config'
import { useLogDisplayLogs } from '@/services/useLogDisplayLogs'
import { filterLog } from '@/lib/log/utils'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import { useCurrentUser } from '@/services/useCurrentUser'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRuns } from '@/services/useTaskRuns'
import { RelativePeriod } from '@/lib/period/types.ts'
import { useLogActions } from '@/components/logdisplay/useLogActions'
import {
  ForecasterNoteGroup,
  LogDisplayDisseminationAction,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import { LogLevel, logLevels, LogMessage, LogType, logTypes } from '@/lib/log'
import { Duration } from 'luxon'
import { useLogFilters } from '@/services/useLogFilters'

interface Props {
  logDisplay: LogsDisplay
  noteGroup: ForecasterNoteGroup | undefined
  taskRunId: string | undefined
}
const props = defineProps<Props>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const { preferredUsername } = useCurrentUser()
const { workflows } = useAvailableWorkflowsStore()

const onlyManualLogs = props.logDisplay.manualLog && !props.logDisplay.systemLog

const duration = onlyManualLogs ? { years: 1 } : { days: 1 }
const period = ref<RelativePeriod | null>({
  startOffsetSeconds: -Duration.fromObject(duration).as('seconds'),
  endOffsetSeconds: 0,
})

const search = ref<string>()
const maxCount = ref<number>(20000)
const selectedLevels = ref<LogLevel[]>([...logLevels])
const selectedLogTypes = ref<LogType[]>([...logTypes])
const isSearchVisible = ref<boolean>(false)
const searchBar = ref<HTMLElement | null>(null)
const shouldHideFilter = ref<boolean>(false)
let hideTimeout: ReturnType<typeof setTimeout> | null = null

const filterDebounce = 100
const debouncedSelectedLevels = refDebounced(selectedLevels, filterDebounce)
const debouncedSelectedLogTypes = refDebounced(selectedLogTypes, filterDebounce)
const debouncedSearch = refDebounced(search, filterDebounce)
const now = ref<Date>(new Date())

const baseFilters = computed(() => {
  const logDisplayId = props.logDisplay.id ?? ''
  if (!period.value) {
    return {
      logDisplayId,
      maxCount: maxCount.value,
    }
  }

  const start = new Date(
    now.value.getTime() + period.value.startOffsetSeconds * 1000,
  )
  const end = new Date(
    now.value.getTime() + period.value.endOffsetSeconds * 1000,
  )
  const startTime = convertJSDateToFewsPiParameter(start)
  const endTime = convertJSDateToFewsPiParameter(end)
  return {
    logDisplayId,
    maxCount: maxCount.value,
    startTime,
    endTime,
  }
})

const { manualFilters, systemFilters, debouncedFilters } = useLogFilters(
  baseFilters,
  () => props.noteGroup,
  () => props.logDisplay,
)

const filterOnTaskRun = (log: LogMessage) => {
  const taskRunId = props.taskRunId?.trim()
  if (!taskRunId) return true
  return log.taskRunId === taskRunId
}

const customFilter = (log: LogMessage) =>
  Boolean(
    filterOnTaskRun(log) &&
    filterLog(
      log,
      debouncedSelectedLevels.value,
      debouncedSelectedLogTypes.value,
      debouncedSearch.value,
      taskRuns.value,
      workflows,
    ),
  )

const { logMessages, isLoading, lastUpdatedTimestamp, groupedByTaskRunId } =
  useLogDisplayLogs(baseUrl, debouncedFilters, customFilter, false)

const taskRunIds = computed(() => {
  const _taskRunIds = logMessages.value.map((logs) => logs.taskRunId)
  const uniqueTaskRunIds = Array.from(new Set(_taskRunIds))
  return uniqueTaskRunIds
})

const { taskRuns } = useTaskRuns(baseUrl, () => ({
  taskRunIds: taskRunIds.value,
}))

const disseminations = computed<LogDisplayDisseminationAction[]>(
  () => props.logDisplay.logDissemination?.disseminationActions ?? [],
)

function refreshLogs() {
  now.value = new Date()
}

const {
  disseminationStatus,
  disseminateLog,
  deleteLog,
  editLog,
  acknowledgeLog,
  unacknowledgeLog,
} = useLogActions({
  baseUrl,
  getLogDisplayId: () => props.logDisplay.id,
  getNoteGroupId: () => props.noteGroup?.id ?? '',
  onRefresh: refreshLogs,
})

async function toggleSearch() {
  isSearchVisible.value = !isSearchVisible.value
  if (!isSearchVisible.value) search.value = undefined
  await nextTick()
  searchBar.value
    ?.querySelector<HTMLElement>(isSearchVisible.value ? 'input' : 'button')
    ?.focus()
}

function scheduleHideFilter() {
  if (hideTimeout) {
    clearTimeout(hideTimeout)
  }
  hideTimeout = setTimeout(() => {
    shouldHideFilter.value = true
  }, 1000)
}

function handleFilterMouseEnter() {
  shouldHideFilter.value = false
  if (hideTimeout) {
    clearTimeout(hideTimeout)
  }
}

const lastUpdatedString = computed<string>(() => {
  const lastUpdated = lastUpdatedTimestamp.value
  if (lastUpdated === null) return '—'
  return toDisplayLocaleString(lastUpdated)
})
</script>

<style scoped>
.log-level-filter-overlay {
  position: absolute;
  bottom: 0;
  z-index: 10;
  transition: opacity 0.2s ease-in-out;
}

.log-level-filter-overlay.hidden {
  opacity: 0;
}

.filter-spacer {
  height: 50px;
  min-height: 50px;
}
</style>
