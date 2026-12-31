<template>
  <div ref="searchBar" class="tw:flex tw:items-center tw:w-full tw:shrink-0">
    <div
      v-if="!isSearchVisible"
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2 tw:w-full"
    >
      <UiIconButton
        @click="toggleSearch"
        class="log-search-button"
        size="bar"
        icon="mdi-magnify"
        :label="t('logDisplay.search')"
      />
      <LogTypeFilter
        v-if="manualFilters.length && systemFilters.length"
        v-model="selectedLogTypes"
      />
      <PeriodFilterControl
        v-model="period"
        :type="onlyManualLogs ? 'onlyLong' : 'onlyShort'"
      />
    </div>
    <UiTextField
      v-else
      v-model="search"
      :aria-label="t('logDisplay.searchLogs')"
      :placeholder="t('logDisplay.search')"
      clearable
      class="log-search tw:px-1"
      @keydown.esc="toggleSearch"
    >
      <template #prefix>
        <UiIconButton
          icon="mdi-arrow-left"
          size="sm"
          :label="t('logDisplay.closeSearch')"
          @click="toggleSearch"
        />
      </template>
    </UiTextField>
  </div>
  <LogLevelFilter
    v-model="selectedLevels"
    class="tw:shrink-0 tw:px-2 tw:pb-2"
  />
  <div class="tw:relative tw:flex tw:flex-1 tw:overflow-y-auto">
    <UiVirtualList
      ref="virtualScroll"
      class="tw:w-full tw:ps-6 tw:pe-1 tw:pb-1"
      :items="groupedByTaskRunId"
      :item-height="50"
      item-key="key"
      :place-rank="placeRank"
    >
      <template #default="{ item }">
        <DateSeparator v-if="item.type === 'dateSeparator'" :date="item.date" />
        <LogItem
          v-else-if="item.type === 'logItem'"
          :logs="item.logs"
          :expanded="isOpen(item)"
          @update:expanded="toggleOpen(item)"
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
    <UiScrollMarks
      :aria-label="t('logDisplay.marks')"
      :sections="daySections"
      :list="virtualScroll"
    />
  </div>
  <div v-if="noteGroup" class="tw:p-2">
    <NewLogMessage :noteGroup="noteGroup" @newNote="onNewNote" />
  </div>
  <PanelRefreshFooter
    :timestamp="lastUpdatedTimestamp"
    :loading="isLoading || isAwaitingNow"
    @refresh="refreshLogs()"
  />
</template>

<script setup lang="ts">
import { systemTimeAuthority } from '@/services/system-time'
import { useNowDefault } from '@/services/useNowDefault'
import { UiScrollMarks } from '@/components/ui/scroll-marks'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import PanelRefreshFooter from '@/components/sidepanel/PanelRefreshFooter.vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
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
import { useLogTaskRuns } from '@/services/useTaskRuns/useLogTaskRuns'
import { RelativePeriod } from '@/lib/period/types.ts'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import { useLogActions } from '@/components/logdisplay/useLogActions'
import { useOpenRuns } from '@/components/logdisplay/useOpenRuns'
import { useOwnNote } from '@/components/logdisplay/useOwnNote'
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

const { t } = useI18n()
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

const filterDebounce = 100
const debouncedSelectedLevels = refDebounced(selectedLevels, filterDebounce)
const debouncedSelectedLogTypes = refDebounced(selectedLogTypes, filterDebounce)
const debouncedSearch = refDebounced(search, filterDebounce)
// Unset until the time of now is known
const now = ref<Date>()
useNowDefault((time) => (now.value = time))
const isAwaitingNow = computed(() => !!period.value && !now.value)

const baseFilters = computed(() => {
  const logDisplayId = props.logDisplay.id ?? ''
  if (!period.value) {
    return {
      logDisplayId,
      maxCount: maxCount.value,
    }
  }

  if (!now.value) return undefined

  const start = new Date(
    now.value.getTime() + period.value.startOffsetSeconds * 1000,
  )
  // 5 seconds more, so that a message that was just posted is not left out
  const end = new Date(
    now.value.getTime() + (period.value.endOffsetSeconds + 5) * 1000,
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

const virtualScroll = useTemplateRef('virtualScroll')
const { isOpen, toggleOpen, getPlaceRank } = useOpenRuns(
  () => props.logDisplay.id,
)
const daySections = useDaySections(groupedByTaskRunId)
const { expectNote, getPlaceRank: placeRank } = useOwnNote({
  items: groupedByTaskRunId,
  isLoading,
  userName: preferredUsername,
  scrollToIndex: (index) => virtualScroll.value?.scrollToIndex(index),
  getPlaceRank,
})
function onNewNote() {
  expectNote()
  refreshLogs()
}

const { taskRuns } = useLogTaskRuns(logMessages, isLoading)

const disseminations = computed<LogDisplayDisseminationAction[]>(
  () => props.logDisplay.logDissemination?.disseminationActions ?? [],
)

function refreshLogs() {
  now.value = systemTimeAuthority.now()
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
</script>

<style scoped>
/* A button of 44px takes no more room than a small one, else the filters beside
   it do not fit on one line, or its own line is higher */
.log-search-button {
  margin: calc(
    (var(--ui-control-height-sm) - var(--ui-control-height-bar)) / 2
  );
}

/* For touch a little higher, clear of the areas of the levels below it */
.log-search {
  --shift: min(2px, var(--ui-target-size));
  padding-block: calc(4px - var(--shift)) calc(4px + var(--shift));
}
</style>
