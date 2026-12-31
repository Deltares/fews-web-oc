<template>
  <div class="tw:flex tw:h-full tw:w-full">
    <UiNavigationDrawer
      v-model:open="showFilters"
      :temporary="mdAndDown"
      location="end"
      :label="t('logDisplay.filters')"
      width="350"
    >
      <div class="tw:grid tw:gap-3 tw:p-3">
        <UiSelect
          v-if="manualFilters.length && systemFilters.length"
          :label="t('logDisplay.types')"
          v-model="selectedLogTypes"
          :items="
            logTypes.map((value) => ({
              value,
              label: toTitleCase(t(`logDisplay.type.${value}`)),
            }))
          "
          clearable
        />
        <UiSelect
          :label="t('logDisplay.levels')"
          v-model="selectedLevels"
          :items="
            logLevels.map((value) => ({
              value,
              label: levelToTitle(value, t),
              icon: levelToIcon(value),
            }))
          "
          multiple
          chips
        />
        <UiDatePicker
          :label="t('logDisplay.date')"
          :model-value="
            endDate
              ? DateTime.fromJSDate(endDate, { zone: 'local' }).toISODate()
              : null
          "
          @update:model-value="updateEndDate"
        />
        <UiNumberField
          :label="t('logDisplay.daysBack')"
          v-model="daysBack"
          :format="{ maximumFractionDigits: 0 }"
          :max="365"
          :min="1"
        />
        <UiNumberField
          :label="t('logDisplay.limit')"
          v-model="maxCount"
          :format="{ maximumFractionDigits: 0 }"
          :step="10000"
          :min="1"
        />
      </div>
    </UiNavigationDrawer>
    <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
      <UiToolbar>
        <UiButton
          @click="showFilters = !showFilters"
          :aria-label="
            showFilters
              ? t('logDisplay.hideFilters')
              : t('logDisplay.showFilters')
          "
        >
          <UiIcon
            :name="showFilters ? 'mdi-menu-open' : 'mdi-menu-close'"
            size="1.5em"
          />
        </UiButton>
        <UiSpacer />
        <UiIconButton
          icon="mdi-refresh"
          @click="refreshLogs"
          :loading="isLoading || !endDate"
          :label="t('sidePanel.refresh')"
        />
        <span class="tw:mx-2">{{ t('logDisplay.total') }}</span>
        <!-- No 0 before there is an answer -->
        <span style="width: 4rem">
          {{ isFirstLoad ? '…' : logMessages.length }}</span
        >
      </UiToolbar>
      <div class="logs-container">
        <div class="tw:flex-none tw:flex tw:justify-center tw:py-2">
          <div class="tw:flex-none tw:flex tw:flex-col tw:gap-2 tw:items-start">
            <NewLogMessage
              v-if="noteGroup"
              :noteGroup="noteGroup"
              @newNote="onNewNote"
            />
            <UiTextField
              v-model="search"
              :placeholder="t('logDisplay.search')"
              prepend-icon="mdi-magnify"
              clearable
            />
          </div>
        </div>
        <div v-if="groupedByTaskRunId.length" class="logs-list">
          <UiVirtualList
            ref="logList"
            class="tw:min-w-0 tw:flex-1 tw:ps-6 tw:md:pe-6"
            :items="groupedByTaskRunId"
            :item-height="50"
            item-key="key"
            :place-rank="placeRank"
          >
            <template #default="{ item }">
              <DateSeparator
                v-if="item.type === 'dateSeparator'"
                :date="item.date"
              />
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
            :list="logList"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { UiScrollMarks } from '@/components/ui/scroll-marks'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDatePicker from '@/components/ui/date-time/UiDatePicker.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { DateTime } from 'luxon'
import { UiNavigationDrawer } from '@/components/ui/drawer'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { ref, computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBreakpoints } from '@/services/useBreakpoints'
import LogItem from './LogItem.vue'
import DateSeparator from './DateSeparator.vue'
import {
  type LogType,
  type LogLevel,
  logLevels,
  filterLog,
  logTypes,
  toTitleCase,
  LogMessage,
  levelToTitle,
  levelToIcon,
} from '@/lib/log'
import {
  type ForecasterNoteGroup,
  type LogsDisplay,
} from '@deltares/fews-pi-requests'
import { useLogDisplayLogs } from '@/services/useLogDisplayLogs'
import { configManager } from '@/services/application-config'
import { refDebounced } from '@vueuse/core'
import { useCurrentUser } from '@/services/useCurrentUser'
import { addDuration, convertJSDateToFewsPiParameter } from '@/lib/date'
import { systemTimeAuthority } from '@/services/system-time'
import { useNowDefault } from '@/services/useNowDefault'
import {
  fromWallClockDate,
  toDisplayDateTime,
  toWallClockDate,
} from '@/lib/date/timeZone'
import NewLogMessage from './NewLogMessage.vue'
import { useLogTaskRuns } from '@/services/useTaskRuns/useLogTaskRuns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useDaySections } from './useDaySections'
import { useLogActions } from './useLogActions'
import { useOpenRuns } from './useOpenRuns'
import { useOwnNote } from './useOwnNote'
import { useLogFilters } from '@/services/useLogFilters'

interface Props {
  logDisplay: LogsDisplay
  noteGroup?: ForecasterNoteGroup
}

const props = defineProps<Props>()
const { t } = useI18n()
// Below 1024px the 350px filters drawer next to the main drawer would leave
// too little room for the log, so it is an overlay, closed at start
const { mdAndDown } = useBreakpoints()

const showFilters = ref<boolean>(!mdAndDown.value)

const search = ref<string>()
const maxCount = ref<number>(20000)
const selectedLevels = ref<LogLevel[]>([...logLevels])
const selectedLogTypes = ref<LogType | null>(null)

const daysBack = ref<number>(2)
// The date input works in local time, so it gets the date and time in the
// display time zone as local date. Unset until the time of now is known.
const endDate = ref<Date>()
// Today, unless the user chose a date
let isEndDateChosen = false
useNowDefault((now) => {
  if (!isEndDateChosen) endDate.value = toWallClockDate(now)
})

function updateEndDate(value: unknown) {
  if (typeof value === 'string') {
    isEndDateChosen = true
    endDate.value = DateTime.fromISO(value, { zone: 'local' }).toJSDate()
  }
}

const { isOpen, toggleOpen, getPlaceRank } = useOpenRuns(
  () => props.logDisplay.id,
)

const { preferredUsername } = useCurrentUser()
const { workflows } = useAvailableWorkflowsStore()

const baseFilters = computed(() => {
  if (!endDate.value) return undefined
  const end = fromWallClockDate(endDate.value)
  const startTime = convertJSDateToFewsPiParameter(
    addDuration(end, { days: -daysBack.value }),
  )
  // Set endTime to 23:59:59 of the endDate
  const endOfDay = toDisplayDateTime(end).endOf('day').toJSDate()
  const endTime = convertJSDateToFewsPiParameter(endOfDay)
  return {
    logDisplayId: props.logDisplay.id,
    maxCount: maxCount.value,
    startTime,
    endTime,
  }
})

const {
  manualFilters,
  systemFilters,
  debouncedFilters,
  isPending: isFilterPending,
} = useLogFilters(
  baseFilters,
  () => props.noteGroup,
  () => props.logDisplay,
)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const filterDebounce = 100
const debouncedSelectedLevels = refDebounced(selectedLevels, filterDebounce)
const debouncedSelectedLogTypes = refDebounced(selectedLogTypes, filterDebounce)
const debouncedSearch = refDebounced(search, filterDebounce)

const customFilter = (log: LogMessage) =>
  Boolean(
    filterLog(
      log,
      debouncedSelectedLevels.value,
      debouncedSelectedLogTypes.value ? [debouncedSelectedLogTypes.value] : [],
      debouncedSearch.value,
      taskRuns.value,
      workflows,
    ),
  )

const { logMessages, isLoading, groupedByTaskRunId } = useLogDisplayLogs(
  baseUrl,
  debouncedFilters,
  customFilter,
  false,
)

const isFirstLoad = computed(
  () =>
    !logMessages.value.length &&
    (!endDate.value || isFilterPending.value || isLoading.value),
)

const logList = useTemplateRef('logList')
const daySections = useDaySections(groupedByTaskRunId)
const { expectNote, getPlaceRank: placeRank } = useOwnNote({
  items: groupedByTaskRunId,
  isLoading,
  userName: preferredUsername,
  scrollToIndex: (index) => logList.value?.scrollToIndex(index),
  getPlaceRank,
})
function onNewNote() {
  expectNote()
  refreshLogs()
}

const { taskRuns } = useLogTaskRuns(logMessages, isLoading)

const disseminations = computed(
  () => props.logDisplay.logDissemination?.disseminationActions ?? [],
)

function refreshLogs() {
  // Set endDate to now + 5 seconds to ensure the backend will return the latest logs
  isEndDateChosen = false
  endDate.value = toWallClockDate(
    addDuration(systemTimeAuthority.now(), { seconds: 5 }),
  )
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
</script>

<style scoped>
.logs-container {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}
.logs-list {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}
.logs-container > :not(.logs-list) > *,
.logs-list > [data-name='ui-virtual-list'] > :deep(*) {
  width: min(100%, 1100px);
  margin-inline: auto;
}
</style>
