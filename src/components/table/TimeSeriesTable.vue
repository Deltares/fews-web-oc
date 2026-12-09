<template>
  <div
    ref="tableContainer"
    class="table-container"
    @keydown.esc="deselectEditRows"
  >
    <div v-if="editableHeaders.length && !readOnlyMode" class="table-toolbar">
      <div class="table-toolbar__heading">
        <span class="table-toolbar__title">Time series</span>
        <span v-if="isEditing" class="table-toolbar__badge">Editing</span>
        <span class="table-toolbar__description">
          <template v-if="selectedRowDates.size">
            {{ selectedRowDates.size }}
            {{ selectionSeriesId ? 'cells' : 'rows' }} selected
          </template>
          <template v-else-if="isEditing"
            >Changes are staged until saved</template
          >
          <template v-else
            >Select a series to edit, or edit all available data</template
          >
        </span>
      </div>
      <div class="table-toolbar__actions">
        <template v-if="isEditing">
          <UiButton v-if="selectedRowDates.size" @click="clearSelected"
            >Clear selection</UiButton
          >
          <template v-if="editedSeriesIds.length > 1">
            <UiButton @click="stopEdit">Discard all</UiButton>
            <UiButton
              variant="filled"
              :disabled="!changedSeriesIds.size"
              @click="saveAllChanges"
            >
              Save all changes
            </UiButton>
          </template>
        </template>
        <UiButton
          v-else
          variant="outlined"
          :disabled="isWaitingForTableUpdate"
          @click="editAllTimeSeries"
        >
          <i class="mdi mdi-pencil-outline" aria-hidden="true" />
          Edit data
        </UiButton>
      </div>
    </div>
    <v-tooltip v-model="tooltip" :activator="activator" :key="activator">
      <TableTooltip v-bind="tooltipItem">/</TableTooltip>
    </v-tooltip>
    <v-data-table-virtual
      ref="virtualTable"
      class="data-table"
      :headers="tableHeaders"
      :items="tableData"
      :expanded="editedSeriesIds"
      :loading="isWaitingForTableUpdate || isLoadingMore"
      v-model:sortBy="sortBy"
      item-value="date"
      :item-height="virtualItemHeight"
      density="compact"
      no-filter
      fixed-header
      height="100%"
    >
      <template v-slot:headers="{ columns, toggleSort, isSorted, getSortIcon }">
        <tr>
          <template v-for="(column, index) in columns" :key="index">
            <th
              v-if="column.key === 'date'"
              class="table-header table-date sticky-column"
              scope="col"
              :class="{
                'v-data-table__th--sorted': isSorted(column),
                'v-data-table__th--sortable': column.sortable && !isEditing,
              }"
            >
              <div class="table-header-indicator-text">
                <button
                  v-if="column.sortable && !isEditing"
                  type="button"
                  class="table-sort-button"
                  @click="toggleSort(column)"
                >
                  {{ column.title }}
                  <v-icon
                    class="v-data-table-header__sort-icon"
                    :icon="getSortIcon(column)"
                    aria-hidden="true"
                  />
                </button>
                <span v-else>{{ column.title }}</span>
                <div
                  v-if="isEditing && nonEquidistantSeries.length > 0"
                  class="table-header__actions"
                >
                  <v-tooltip
                    :text="
                      rowAdditionDisabledReason ||
                      'Insert row before selected row'
                    "
                    location="bottom"
                  >
                    <template #activator="{ props: tooltipProps }">
                      <span v-bind="tooltipProps">
                        <v-btn
                          icon="mdi-table-row-plus-before"
                          aria-label="Insert row before selected row"
                          @click="addRowToTimeSeries(selected, 'before')"
                          color="primary"
                          variant="text"
                          density="compact"
                          :disabled="rowAdditionDisabled"
                        />
                      </span>
                    </template>
                  </v-tooltip>
                  <v-tooltip
                    :text="
                      rowAdditionDisabledReason ||
                      'Insert row after selected row'
                    "
                    location="bottom"
                  >
                    <template #activator="{ props: tooltipProps }">
                      <span v-bind="tooltipProps">
                        <v-btn
                          icon="mdi-table-row-plus-after"
                          aria-label="Insert row after selected row"
                          @click="addRowToTimeSeries(selected, 'after')"
                          color="primary"
                          variant="text"
                          density="compact"
                          :disabled="rowAdditionDisabled"
                        />
                      </span>
                    </template>
                  </v-tooltip>
                </div>
              </div>
              <div class="table-header-indicator-color"></div>
            </th>
            <th
              v-else
              class="table-header"
              scope="col"
              :class="{
                'table-header--editing': isEditingTimeSeries(
                  column.key as string,
                ),
              }"
            >
              <div class="table-header-indicator">
                <div class="table-header-indicator-text">
                  <span>{{ column.title }}</span>
                  <template
                    v-if="
                      (column as unknown as TableHeaders).editable &&
                      !readOnlyMode
                    "
                  >
                    <div
                      v-if="isEditingTimeSeries(column.key as string)"
                      class="table-header__actions"
                    >
                      <UiButton
                        @click="save(column.key as string)"
                        :disabled="!canSaveTimeSeries(column.key as string)"
                        variant="filled"
                        >Save</UiButton
                      >
                      <UiButton @click="stopEditTimeSeries(column.key || '')"
                        >Cancel</UiButton
                      >
                    </div>
                    <UiButton
                      v-else
                      @click="toggleEditTimeSeries(column.key as string)"
                      :aria-label="`Edit ${column.title}`"
                    >
                      <i class="mdi mdi-pencil-outline" aria-hidden="true" />
                      Edit
                    </UiButton>
                  </template>
                </div>
                <div
                  v-if="isEditingTimeSeries(column.key as string)"
                  class="table-edit-fields"
                  aria-hidden="true"
                >
                  <span>Value</span>
                  <span>Quality</span>
                  <span>Comment</span>
                </div>
                <div
                  class="table-header-indicator-color"
                  :style="{
                    'background-color': (column as unknown as TableHeaders)
                      .color,
                  }"
                ></div>
              </div>
            </th>
          </template>
        </tr>
      </template>
      <template #item="{ item }">
        <tr
          :class="{
            highlighted:
              isEditing && selectionSeriesId !== undefined
                ? false
                : isEditing && selectedRowDates.size > 0
                  ? selectedRowDates.has(item.date.getTime())
                  : selected?.date === item.date,
            'row-selected':
              selectionSeriesId === undefined &&
              selectedRowDates.has(item.date.getTime()),
            'row-selectable': isEditing,
          }"
          :data-row-date="item.date.toISOString()"
          :aria-selected="isRowSelected(item)"
          :tabindex="isEditing ? -1 : undefined"
          @mousedown="(e) => handleRowMouseDown(e, item)"
          @click="(e) => handleRowClick(e, item)"
          @keydown="handleEditFieldKeydown($event, item)"
        >
          <td class="table-date sticky-column">
            <v-text-field
              v-if="isEditing && item.isNewRow"
              :modelValue="toISOString(item.date)"
              @blur="
                item.date = fromDisplayDateTimeInputValue($event.target.value)
              "
              hide-details
              class="table-cell-editable"
              density="compact"
              variant="plain"
              type="datetime-local"
            />
            <div v-else class="table-date-content">
              <input
                v-if="isEditing"
                type="checkbox"
                class="table-row-checkbox"
                :aria-label="`Select row at ${item.date.toISOString()}`"
                :checked="
                  selectionSeriesId === undefined &&
                  selectedRowDates.has(item.date.getTime())
                "
                @click.stop="handleDateCellClick($event, item.date.getTime())"
              />
              {{ d(item.date, 'timeSeriesTable__date') }}
            </div>
          </td>
          <td
            v-for="id in seriesIds"
            :key="id"
            :class="{
              'cell-selected':
                selectionSeriesId === id &&
                selectedRowDates.has(item.date.getTime()),
            }"
          >
            <!-- Table cell when editing data -->
            <TableCellEdit
              v-if="isEditing && canEditItem(item, id)"
              :id="id"
              :item="getEditableItem(item)"
              :modified="isCellModified(item, id)"
              :focused-field="
                isCellInSelection(item.date.getTime(), id) &&
                focusedEditField?.seriesId === id
                  ? focusedEditField.field
                  : undefined
              "
              @update:item="(event, field) => onUpdateItem(event, field)"
              @focus-field="
                focusedEditField = $event
                  ? { seriesId: id, field: $event }
                  : undefined
              "
            />
            <!-- Table cell when not editing data. Shows additional info about flags. -->
            <TableCell
              v-show="!(isEditing && canEditItem(item, id))"
              :id="id"
              :item="item"
              @mouseenter="(event: MouseEvent) => showTooltip(event, item[id])"
              @mouseleave="(event: MouseEvent) => hideTooltip(event)"
            />
          </td>
        </tr>
      </template>
    </v-data-table-virtual>
    <v-tooltip
      v-if="props.selectedDate && !isSelectedDateVisible"
      text="Back to selected date"
      :location="selectedDateDirection === 'up' ? 'bottom' : 'top'"
    >
      <template #activator="{ props: tooltipProps }">
        <button
          v-bind="tooltipProps"
          type="button"
          class="table-date-return"
          :class="`table-date-return--${selectedDateDirection}`"
          :style="[
            selectedDateButtonStyle,
            { '--selected-date-elevation': selectedDateElevation },
          ]"
          data-testid="return-to-selected-date"
          aria-label="Back to selected date"
          @click="selectDateRow(true)"
        >
          <time :datetime="props.selectedDate.toISOString()">
            {{ d(props.selectedDate, 'timeSeriesTable__date') }}
          </time>
          <UiIcon
            :name="
              selectedDateDirection === 'up' ? 'mdi-arrow-up' : 'mdi-arrow-down'
            "
            size="15px"
          />
        </button>
      </template>
    </v-tooltip>
    <div class="table-status-bar" data-testid="table-status">
      <div class="table-status-bar__summary">
        <span v-if="!isEditing" data-testid="table-status-row-count">
          {{ tableData.length }} {{ tableData.length === 1 ? 'row' : 'rows' }}
          loaded
        </span>
        <span
          v-if="loadedDateRange && !isEditing"
          class="table-status-bar__date-range"
          data-testid="table-status-date-range"
          aria-label="Loaded date range"
        >
          <v-chip
            class="table-status-bar__date-chip"
            height="24"
            variant="tonal"
          >
            <button
              type="button"
              class="table-status-bar__date-chip-action"
              data-testid="jump-to-first-loaded-row"
              aria-label="Jump to first loaded row"
              @click="scrollToLoadedBoundary('first')"
            >
              <UiIcon name="mdi-page-first" size="15px" />
              <time :datetime="loadedDateRange.start.toISOString()">
                {{ d(loadedDateRange.start, 'timeSeriesTable__date') }}
              </time>
            </button>
            <span
              class="table-status-bar__date-divider"
              aria-hidden="true"
            ></span>
            <button
              type="button"
              class="table-status-bar__date-chip-action"
              data-testid="jump-to-last-loaded-row"
              aria-label="Jump to last loaded row"
              @click="scrollToLoadedBoundary('last')"
            >
              <time :datetime="loadedDateRange.end.toISOString()">
                {{ d(loadedDateRange.end, 'timeSeriesTable__date') }}
              </time>
              <UiIcon name="mdi-page-last" size="15px" />
            </button>
          </v-chip>
        </span>
      </div>
      <output
        class="table-status-bar__activity"
        data-testid="table-status-activity"
        aria-live="polite"
        aria-atomic="true"
      >
        <template v-if="isEditing">
          <span class="table-status-bar__keyboard-hint">
            <span>
              <kbd>Tab</kbd> / <kbd>Enter</kbd>:
              {{ selectedRowDates.size > 0 ? 'cycle fields' : 'move fields' }}
            </span>
            <span v-if="selectedRowDates.size === 0">
              <kbd>{{ isMac ? '⌘' : 'Ctrl' }}</kbd
              >+click / drag: select cells
            </span>
            <span v-if="selectedRowDates.size > 0">
              <kbd>Shift</kbd>+<kbd>Up</kbd> / <kbd>Down</kbd>:
              {{
                selectedRowDates.size === 1
                  ? 'extend selection'
                  : 'adjust selection'
              }}
            </span>
            <span v-if="selectedRowDates.size > 0">
              <kbd>Esc</kbd>: deselect rows
            </span>
            <span
              v-if="
                focusedEditField && canSaveTimeSeries(focusedEditField.seriesId)
              "
            >
              <kbd>{{ isMac ? '⌘' : 'Ctrl' }}</kbd
              >+<kbd>Enter</kbd>: save column
            </span>
          </span>
        </template>
        <template v-else-if="props.isLoadingMore">Loading more data</template>
        <template v-else-if="isWaitingForTableUpdate || props.isLoading">
          Updating table
        </template>
      </output>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  computed,
  nextTick,
  onBeforeMount,
  onMounted,
  onUnmounted,
  provide,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { useTheme } from '@/services/useTheme'
import { watchDebounced } from '@vueuse/core'
import TableTooltip from './TableTooltip.vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { Series } from '@/lib/timeseries/timeSeries'
import { getUniqueSeriesIds } from '@/lib/charts/getUniqueSeriesIds'
import type { TableHeaders } from '@/lib/table/types/TableHeaders'
import { createTableHeaders } from '@/lib/table/createTableHeaders'
import { createSeriesDateIndex } from '@/lib/table/createSeriesDateIndex'
import {
  createTableDataPage,
  createTableData,
  getTableSeriesDataLengths,
  mergeTableData,
  tableDataToTimeSeries,
  type TableData,
  type TableSeriesField,
  TableSeriesData,
} from '@/lib/table/tableData'
import { useFewsPropertiesStore } from '@/stores/fewsProperties'
import { useConfigStore } from '@/stores/config'
import TableCellEdit from '@/components/table/TableCellEdit.vue'
import TableCell from '@/components/table/TableCell.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  createFlagColorResolver,
  flagColorResolverKey,
} from './flagColorResolver'
import {
  getDateWithMinutesOffset,
  getMidpointOfDates,
  toISOString,
} from '@/lib/date'
import { type ChartsSettings } from '@/lib/topology/componentSettings'
import { findDateIndex } from '@/lib/utils/dates'
import type { PaginatedTimeSeriesPageUpdate } from '@/services/useTimeSeries'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { fromDisplayDateTimeInputValue } from '@/lib/date/timeZone'

interface Props {
  config: ChartConfig
  series: Record<string, Series>
  settings: ChartsSettings['timeSeriesTable']
  isLoading: boolean
  isLoadingMore?: boolean
  allowLoadMore?: boolean
  selectedDate?: Date
  pageUpdate?: PaginatedTimeSeriesPageUpdate
}

const props = withDefaults(defineProps<Props>(), {
  isLoadingMore: false,
  allowLoadMore: false,
})
const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform)

const emit = defineEmits(['change', 'update:isEditing', 'load-more-data'])

const store = useFewsPropertiesStore()
const configStore = useConfigStore()
const { d } = useDisplayDateFormat()
const { name: themeName } = useTheme()
const flagColorResolver = shallowRef(createFlagColorResolver())

provide(flagColorResolverKey, (color) => flagColorResolver.value(color))
watch(
  themeName,
  () => {
    flagColorResolver.value = createFlagColorResolver()
  },
  { flush: 'post' },
)

const readOnlyMode = ref<boolean>(configStore.general.readonlyMode ?? false)

const seriesIds = ref<string[]>([])
const tooltip = ref<boolean>(false)
const tooltipItem = ref<any>({})
const activator = ref<string>('')
const selected = ref<TableData>()
const selectedRowDates = ref<Set<number>>(new Set())
const selectionAnchorDate = ref<number>()
// Undefined selects whole rows; otherwise only cells in this series column.
const selectionSeriesId = ref<string>()
const focusedEditField = ref<{
  seriesId: string
  field: TableSeriesField
}>()
const tableData = ref<TableData[]>([])
const loadedDateRange = computed(() => {
  const firstRow = tableData.value[0]
  const lastRow = tableData.value.at(-1)
  if (!firstRow || !lastRow) return undefined

  return { start: firstRow.date, end: lastRow.date }
})
const newTableData = ref<TableData[]>([])
const changedSeriesIds = computed(() => {
  const changedIds = new Set<string>()
  const originalRows = new Map(
    tableData.value.map((row) => [row.date.getTime(), row]),
  )
  for (const row of newTableData.value) {
    const originalRow = originalRows.get(row.date.getTime())
    for (const seriesId of editedSeriesIds.value) {
      if (hasEditedSeriesChanges(row, originalRow, seriesId)) {
        changedIds.add(seriesId)
      }
    }
  }
  return changedIds
})

function hasEditedSeriesChanges(
  row: TableData,
  originalRow: TableData | undefined,
  seriesId: string,
) {
  const data = row[seriesId]
  if (!data || data instanceof Date) return false
  if (row.isNewRow) return data.y !== null && data.y !== undefined
  const originalData = originalRow?.[seriesId]
  if (originalData instanceof Date) return false
  const fields: TableSeriesField[] = ['y', 'flagEdit', 'comment']
  return fields.some(
    (field) =>
      field in data &&
      (field === 'comment'
        ? (data.comment ?? '') !== (originalData?.comment ?? '')
        : data[field] !== originalData?.[field]),
  )
}
const tableHeaders = ref<TableHeaders[]>([])
const editableHeaders = computed(() =>
  tableHeaders.value.filter((header) => header.editable),
)
const tableContainer = ref<HTMLElement | null>(null)
const tableScrollElement = ref<HTMLElement | null>(null)
const isSelectedDateVisible = ref(true)
const selectedDateDirection = ref<'up' | 'down'>('down')
const selectedDateElevation = ref(0)
const selectedDateButtonStyle = ref<Record<string, string>>({})
const virtualTable = ref<{
  scrollToIndex: (index: number, position?: 'start' | 'center' | 'end') => void
} | null>(null)
const virtualItemHeight = 32
const paginationThreshold = 100
let seriesDataLengths = new Map<string, number>()
let lastProcessedPageRevision = 0
let hasPendingTopLoad = false
let selectedDateVisibilityFrame: number | undefined
let selectedDateResizeObserver: ResizeObserver | undefined
let dragSelection:
  | {
      startDate: number
      seriesId?: string
      additive: boolean
      active: boolean
      baseSelection: Set<number>
      pointer: { x: number; y: number }
      lastRow?: HTMLElement
    }
  | undefined
let dragScrollFrame: number | undefined
let suppressRowClick = false
const dragScrollEdge = 32
const dragScrollMaxSpeed = 24

const isEditing = ref<boolean>(false)
const editedSeriesIds = ref<string[]>([])

const nonEquidistantSeries = computed(() => {
  return Object.entries(props.series)
    .filter(([_, series]) =>
      series.header.timeStep !== undefined && 'unit' in series.header.timeStep
        ? series.header.timeStep?.unit.toLowerCase() === 'nonequidistant'
        : false,
    )
    .map(([id]) => id)
})

const dateOrder = computed(() =>
  props.settings.sortDateTimeColumn === 'ascending' ? 'asc' : 'desc',
)
type SortItem = { key: string; order: 'asc' | 'desc' }
const sortBy = ref<SortItem[]>([
  {
    key: 'date',
    order: dateOrder.value,
  },
])
const isDateDescending = computed(
  () => sortBy.value.find((item) => item.key === 'date')?.order === 'desc',
)

function getDisplayIndex(dateIndex: number) {
  return isDateDescending.value
    ? tableData.value.length - 1 - dateIndex
    : dateIndex
}

watch(
  dateOrder,
  (order) => {
    const dateSortItem = sortBy.value.find((item) => item.key === 'date')
    if (!dateSortItem) return

    dateSortItem.order = order
  },
  { immediate: true },
)

onBeforeMount(() => {
  if (props.config !== undefined) {
    seriesIds.value = getUniqueSeriesIds(props.config.series)
    tableHeaders.value = createTableHeaders(
      props.config.series,
      seriesIds.value,
      props.settings.allowDateTimeSorting,
    )
  }

  store.loadFlags().then(() => {
    store.setFlagQualities()
    if (props.config !== undefined) {
      tableData.value = createTableData(
        props.config.series,
        props.series,
        seriesIds.value,
      )
      seriesDataLengths = getTableSeriesDataLengths(
        props.config.series,
        props.series,
        seriesIds.value,
      )
      lastProcessedPageRevision = props.pageUpdate?.revision ?? 0
      selectDateRow(true)
    }
    isWaitingForTableUpdate.value = props.isLoading
  })
  store.loadFlagSources()
})

watch(isEditing, (value) => {
  emit('update:isEditing', value)
})

watch(
  () => props.config,
  () => {
    if (props.config === undefined) return
    seriesIds.value = getUniqueSeriesIds(props.config.series)
    tableHeaders.value = createTableHeaders(
      props.config.series,
      seriesIds.value,
      props.settings.allowDateTimeSorting,
    )
  },
)

// We debounce the table update, so even though loading the time series may have
// finished, updating the table items may not. Keep the loading indicator until
// the table items have been updated.
const isWaitingForTableUpdate = ref(true)
let lastPageSeriesUpdate = new Map<string, Date | undefined>()
watch(
  () => props.isLoading,
  () => (isWaitingForTableUpdate.value = true),
)
watchDebounced(
  // We cannot use a getter on props.series directly here, since it is not
  // reassigned, but instead its contents are modified. We also do not want to
  // use a deep watcher, because it would watch the entire contents of the
  // series for changes, which is rather inefficient. Instead, we watch an array
  // of last updated dates.
  () => Object.values(props.series).map((series) => series.lastUpdated),
  async () => {
    if (samePageSeriesUpdate()) {
      lastPageSeriesUpdate.clear()
      return
    }
    await updateTableData()
  },
  { debounce: 500, maxWait: 1000 },
)

watch(
  () => props.pageUpdate?.revision,
  async (revision) => {
    const pageUpdate = props.pageUpdate
    if (
      revision === undefined ||
      pageUpdate === undefined ||
      revision <= lastProcessedPageRevision
    ) {
      return
    }

    await nextTick()
    await updateTableData(pageUpdate)
    lastPageSeriesUpdate = getSeriesLastUpdated()
  },
  { flush: 'post' },
)

function getSeriesLastUpdated() {
  return new Map(
    Object.entries(props.series).map(([id, series]) => [
      id,
      series.lastUpdated,
    ]),
  )
}

function samePageSeriesUpdate() {
  if (lastPageSeriesUpdate.size !== Object.keys(props.series).length) {
    return false
  }

  return [...lastPageSeriesUpdate].every(
    ([id, lastUpdated]) => props.series[id]?.lastUpdated === lastUpdated,
  )
}

async function updateTableData(pageUpdate?: PaginatedTimeSeriesPageUpdate) {
  if (props.series === undefined || isEditing.value) return

  const previousRowCount = tableData.value.length
  const isNewPage =
    pageUpdate !== undefined &&
    pageUpdate.revision > lastProcessedPageRevision &&
    tableData.value.length > 0
  const pageData = isNewPage
    ? createTableDataPage(
        props.config.series,
        props.series,
        seriesIds.value,
        seriesDataLengths,
        pageUpdate.direction,
      )
    : undefined
  const updatedTableData = pageData
    ? mergeTableData(tableData.value, pageData.rows)
    : createTableData(props.config.series, props.series, seriesIds.value)

  seriesDataLengths = pageData
    ? pageData.seriesDataLengths
    : getTableSeriesDataLengths(
        props.config.series,
        props.series,
        seriesIds.value,
      )
  if (isNewPage) lastProcessedPageRevision = pageUpdate.revision
  tableData.value = updatedTableData

  if (hasPendingTopLoad) {
    hasPendingTopLoad = false
    const addedRowCount = Math.max(
      updatedTableData.length - previousRowCount,
      0,
    )
    if (addedRowCount > 0) {
      await nextTick()
      if (tableScrollElement.value) {
        tableScrollElement.value.scrollTop += addedRowCount * virtualItemHeight
      }
    }
  }

  if (props.selectedDate !== undefined) {
    await nextTick()
    selectDateRow(previousRowCount === 0)
  }

  isWaitingForTableUpdate.value = props.isLoading
}

onMounted(async () => {
  await nextTick()
  tableScrollElement.value =
    tableContainer.value?.querySelector<HTMLElement>('.v-table__wrapper') ??
    null
  tableScrollElement.value?.addEventListener('scroll', handleTableScroll, {
    passive: true,
  })
  if (tableContainer.value) {
    selectedDateResizeObserver = new ResizeObserver(
      updateSelectedDateVisibility,
    )
    const resizeTargets = [
      tableContainer.value,
      tableScrollElement.value,
      tableScrollElement.value?.querySelector('thead'),
      tableScrollElement.value?.querySelector('th.table-date'),
    ]
    for (const target of resizeTargets) {
      if (target) selectedDateResizeObserver.observe(target)
    }
  }
  selectDateRow(true)
})

watch(
  () => props.selectedDate,
  async (selectedDate) => {
    if (selectedDate === undefined) return
    await nextTick()
    selectDateRow(true)
  },
)

onUnmounted(() => {
  tableScrollElement.value?.removeEventListener('scroll', handleTableScroll)
  selectedDateResizeObserver?.disconnect()
  stopDragSelection()
  if (selectedDateVisibilityFrame !== undefined) {
    cancelAnimationFrame(selectedDateVisibilityFrame)
  }
})

const showTooltip = (event: MouseEvent, item: any) => {
  if (!item.tooltip) return
  const id = 'tooltip' + Math.random().toString(16).slice(2) // NOSONAR(S2245) non-cryptographic PRNG
  const element = event.target as HTMLElement
  if (!element) return
  element.id = id
  activator.value = `#${id}`
  tooltip.value = true
  tooltipItem.value = {
    flag: item.flag,
    flagName: store.getFlagName(item.flag),
    flagSource: store.getFlagSourceName(item.flagSource),
    flagColor: item.flagColor,
    user: item.user,
    comment: item.comment,
  }
}

const hideTooltip = (event: MouseEvent) => {
  const element = event.target as HTMLElement
  if (!element) return
  element.id = ''
  activator.value = ''
  tooltip.value = false
}

function stopEdit() {
  isEditing.value = false
  editedSeriesIds.value = []
  newTableData.value = []
  cleanupNewRows()
  clearSelected()
  selectDateRow()
}

function clearSelected() {
  selected.value = undefined
  selectedRowDates.value = new Set()
  selectionAnchorDate.value = undefined
  selectionSeriesId.value = undefined
  focusedEditField.value = undefined
}

function isCellInSelection(dateTime: number, seriesId: string) {
  return (
    selectedRowDates.value.has(dateTime) &&
    (selectionSeriesId.value === undefined ||
      selectionSeriesId.value === seriesId)
  )
}

function deselectEditRows(event: KeyboardEvent) {
  if (!isEditing.value || selectedRowDates.value.size === 0) return
  event.preventDefault()
  event.stopPropagation()
  clearSelected()
}

function canSaveTimeSeries(seriesId: string) {
  return isEditingTimeSeries(seriesId) && changedSeriesIds.value.has(seriesId)
}

function getModifiedTimeSeriesData(seriesId: string) {
  const newModifiedData = newTableData.value.filter((item) => {
    const data = item[seriesId] as Partial<TableSeriesData>
    return (
      data !== undefined &&
      !(item.isNewRow && (data.y === null || data.y === undefined))
    )
  })
  return tableDataToTimeSeries(newModifiedData, [seriesId])
}

function save(seriesId: string) {
  if (!canSaveTimeSeries(seriesId)) return
  emit('change', getModifiedTimeSeriesData(seriesId))
  stopEditTimeSeries(seriesId)
}

function saveAllChanges() {
  if (!changedSeriesIds.value.size) return
  const changes: ReturnType<typeof tableDataToTimeSeries> = {}
  for (const id of changedSeriesIds.value) {
    Object.assign(changes, getModifiedTimeSeriesData(id))
  }
  emit('change', changes)
  stopEdit()
}

function editAllTimeSeries() {
  for (const header of editableHeaders.value) {
    if (typeof header.key === 'string' && !isEditingTimeSeries(header.key)) {
      editTimeSeries(header.key)
    }
  }
}

function isCellModified(item: TableData, seriesId: string) {
  const modifiedRow = newTableData.value.find(
    (row) => row.date.getTime() === item.date.getTime(),
  )
  return modifiedRow
    ? hasEditedSeriesChanges(modifiedRow, item, seriesId)
    : false
}

function toggleEditTimeSeries(seriesId: string) {
  if (isEditingTimeSeries(seriesId)) {
    stopEditTimeSeries(seriesId)
  } else {
    editTimeSeries(seriesId)
  }
}

function editTimeSeries(seriesId: string) {
  isEditing.value = true
  if (seriesId !== null) editedSeriesIds.value.push(seriesId)
}

const seriesDateIndex = computed(() => {
  const seriesById = Object.fromEntries(
    props.config.series.map((chartSeries) => [
      chartSeries.id,
      props.series[chartSeries.dataResources[0]] ?? { data: [] },
    ]),
  )
  return createSeriesDateIndex(seriesById)
})

function canEditItem(item: TableData, seriesId: string) {
  if (!editedSeriesIds.value.includes(seriesId)) return false
  if (nonEquidistantSeries.value.includes(seriesId)) return true

  return seriesDateIndex.value.get(seriesId)?.has(item.date.getTime()) ?? false
}

function indexIsInRange(array: unknown[], index: number) {
  return index >= 0 && index < array.length
}

function addRowToTimeSeries(
  row: TableData | undefined,
  position: 'before' | 'after',
) {
  if (rowAdditionDisabled.value) return

  if (row === undefined && tableData.value.length === 0) {
    const newRow = getNewRow(new Date())
    tableData.value.push(newRow)
    newTableData.value.push(newRow)
    selected.value = newRow
    return
  }

  if (row === undefined) return

  const dateSortItem = sortBy.value.find((item) => item.key === 'date')
  const addBefore = dateSortItem
    ? (position === 'before' && dateSortItem.order === 'asc') ||
      (position === 'after' && dateSortItem.order === 'desc')
    : position === 'before'

  const index = tableData.value.findIndex((item) => item.date === row.date)
  const siblingIndex = addBefore ? index - 1 : index + 1

  const minutesOffset = addBefore ? -1 : 1
  const newDate = indexIsInRange(tableData.value, siblingIndex)
    ? getMidpointOfDates(row.date, tableData.value[siblingIndex].date)
    : getDateWithMinutesOffset(row.date, minutesOffset)

  const newRow = getNewRow(newDate)

  tableData.value.splice(index + (addBefore ? 0 : 1), 0, newRow)
  newTableData.value.push(newRow)
}

function getNewRow(date: Date) {
  const newRow: TableData = {
    date,
    isNewRow: {},
  }
  editedSeriesIds.value.forEach((id) => {
    if (nonEquidistantSeries.value.includes(id)) {
      newRow[id] = {
        x: date,
        y: null,
        flagOrigin: 'CORRECTED',
        flagQuality: 'RELIABLE',
        flag: '9',
      }
    }
  })

  return newRow
}

const rowAdditionDisabledReason = computed(() => {
  if (selectedRowDates.value.size > 1) {
    return 'Select only one row to insert a row'
  }
  if (selectedRowDates.value.size === 0 && tableData.value.length > 0) {
    return 'First select a row'
  }
  return ''
})
const rowAdditionDisabled = computed(() => !!rowAdditionDisabledReason.value)

function isRowSelected(item: TableData) {
  return isEditing.value
    ? selectedRowDates.value.has(item.date.getTime())
    : selected.value?.date === item.date
}

function isDateCellTarget(target: Element) {
  return (
    !!target.closest('td.table-date') &&
    !target.closest('input, select, textarea, button')
  )
}

function handleRowClick(e: MouseEvent, item: TableData) {
  if (suppressRowClick) {
    suppressRowClick = false
    return
  }
  if (!isEditing.value || !(e.target instanceof Element)) return
  const editField = e.target.closest<HTMLElement>('[data-edit-field]')
  if (editField) {
    const seriesId = editField.dataset.editSeriesId
    if (seriesId) handleEditFieldClick(e, item.date.getTime(), seriesId)
    return
  }
  if (!isDateCellTarget(e.target)) return

  handleDateCellClick(e, item.date.getTime())
}

function handleDateCellClick(e: MouseEvent, dateTime: number) {
  const additive = e.ctrlKey || e.metaKey
  if (selectionSeriesId.value !== undefined) {
    selectionAnchorDate.value = undefined
  }
  selectionSeriesId.value = undefined
  if (e.shiftKey && selectionAnchorDate.value !== undefined) {
    selectRowRange(
      dateTime,
      additive ? new Set(selectedRowDates.value) : undefined,
    )
  } else if (additive) {
    toggleRowSelection(dateTime)
  } else if (
    selectedRowDates.value.size === 1 &&
    selectedRowDates.value.has(dateTime)
  ) {
    selectedRowDates.value = new Set()
    selectionAnchorDate.value = undefined
  } else {
    selectedRowDates.value = new Set([dateTime])
    selectionAnchorDate.value = dateTime
  }

  updateActiveSelectedRow()
  ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
}

function handleEditFieldClick(
  e: MouseEvent,
  dateTime: number,
  seriesId: string,
) {
  const additive = e.ctrlKey || e.metaKey
  if (!e.shiftKey && !additive) {
    if (!isCellInSelection(dateTime, seriesId)) {
      startCellSelection(seriesId, dateTime)
    }
    return
  }

  if (selectionSeriesId.value !== seriesId) {
    startCellSelection(seriesId, dateTime)
  }
  if (e.shiftKey && selectionAnchorDate.value !== undefined) {
    selectRowRange(
      dateTime,
      additive ? new Set(selectedRowDates.value) : undefined,
    )
  } else {
    toggleCellSelection(dateTime)
  }
  updateActiveSelectedRow()
}

function toggleCellSelection(dateTime: number) {
  const anchor = selectionAnchorDate.value
  // Include the previously clicked cell when starting a Ctrl+click selection.
  if (
    selectedRowDates.value.size === 0 &&
    anchor !== undefined &&
    anchor !== dateTime
  ) {
    selectedRowDates.value = new Set([anchor])
  }
  toggleRowSelection(dateTime)
}

function startCellSelection(seriesId: string, dateTime: number) {
  selectedRowDates.value = new Set()
  selectionSeriesId.value = seriesId
  selectionAnchorDate.value = dateTime
  selected.value = undefined
}

function handleRowMouseDown(e: MouseEvent, item: TableData) {
  if (!isEditing.value || e.button !== 0 || e.shiftKey) return
  if (!(e.target instanceof Element)) return
  // Selects open a native popup on mousedown, so dragging only starts from text inputs.
  const field = e.target.closest<HTMLElement>('input[data-edit-field]')
  if (!field && !isDateCellTarget(e.target)) return

  stopDragSelection()
  dragSelection = {
    startDate: item.date.getTime(),
    seriesId: field?.dataset.editSeriesId,
    additive: e.ctrlKey || e.metaKey,
    active: false,
    baseSelection: new Set(),
    pointer: { x: e.clientX, y: e.clientY },
  }
  window.addEventListener('mousemove', handleDragMouseMove)
  window.addEventListener('mouseup', stopDragSelection)
}

function handleDragMouseMove(e: MouseEvent) {
  if (!dragSelection) return
  if ((e.buttons & 1) === 0) {
    stopDragSelection()
    return
  }
  dragSelection.pointer = { x: e.clientX, y: e.clientY }
  updateDragSelection()
  if (dragSelection.active) {
    e.preventDefault()
    startDragAutoScroll()
  }
}

function getDragScrollBounds(scrollElement: HTMLElement) {
  const bounds = scrollElement.getBoundingClientRect()
  const top =
    scrollElement.querySelector('thead')?.getBoundingClientRect().bottom ??
    bounds.top
  return {
    left: bounds.left,
    right: bounds.left + scrollElement.clientWidth,
    top,
    bottom: bounds.top + scrollElement.clientHeight,
  }
}

function updateDragSelection() {
  const drag = dragSelection
  const scrollElement = tableScrollElement.value
  if (!drag || !scrollElement) return

  const bounds = getDragScrollBounds(scrollElement)
  const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max)
  const x = clamp(drag.pointer.x, bounds.left + 1, bounds.right - 1)
  const y = clamp(drag.pointer.y, bounds.top + 1, bounds.bottom - 1)
  const row = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('tr[data-row-date]')
  if (!row?.dataset.rowDate || !scrollElement.contains(row)) return

  const dateTime = new Date(row.dataset.rowDate).getTime()
  if (!drag.active) {
    if (dateTime === drag.startDate) return
    drag.active = true
    suppressRowClick = true
    drag.baseSelection =
      drag.additive && selectionSeriesId.value === drag.seriesId
        ? new Set(selectedRowDates.value)
        : new Set()
    selectionSeriesId.value = drag.seriesId
    selectionAnchorDate.value = drag.startDate
  }

  drag.lastRow = row
  selectRowRange(dateTime, drag.baseSelection)
  updateActiveSelectedRow()
}

function startDragAutoScroll() {
  if (dragScrollFrame !== undefined) return

  const step = () => {
    dragScrollFrame = undefined
    const scrollElement = tableScrollElement.value
    if (!dragSelection?.active || !scrollElement) return

    const { top, bottom } = getDragScrollBounds(scrollElement)
    const y = dragSelection.pointer.y
    let speed = 0
    if (y < top + dragScrollEdge) {
      speed = -Math.min((top + dragScrollEdge - y) / dragScrollEdge, 1)
    } else if (y > bottom - dragScrollEdge) {
      speed = Math.min((y - bottom + dragScrollEdge) / dragScrollEdge, 1)
    }
    if (speed === 0) return

    scrollElement.scrollTop += Math.round(speed * dragScrollMaxSpeed)
    updateDragSelection()
    dragScrollFrame = requestAnimationFrame(step)
  }
  dragScrollFrame = requestAnimationFrame(step)
}

function stopDragSelection() {
  window.removeEventListener('mousemove', handleDragMouseMove)
  window.removeEventListener('mouseup', stopDragSelection)
  if (dragScrollFrame !== undefined) {
    cancelAnimationFrame(dragScrollFrame)
    dragScrollFrame = undefined
  }
  if (dragSelection?.active) {
    if (dragSelection.seriesId === undefined) {
      dragSelection.lastRow?.focus({ preventScroll: true })
    }
    // A click only follows when mouseup lands in the start row; reset afterwards.
    setTimeout(() => (suppressRowClick = false))
  }
  dragSelection = undefined
}

function updateActiveSelectedRow() {
  const activeDate = [...selectedRowDates.value].at(-1)
  selected.value = tableData.value.find(
    (row) => row.date.getTime() === activeDate,
  )
}

function selectRowRange(
  dateTime: number,
  baseSelection: Set<number> = new Set(),
) {
  const anchorIndex = tableData.value.findIndex(
    (row) => row.date.getTime() === selectionAnchorDate.value,
  )
  const targetIndex = tableData.value.findIndex(
    (row) => row.date.getTime() === dateTime,
  )
  if (anchorIndex < 0 || targetIndex < 0) return

  const nextSelection = new Set(baseSelection)
  const startIndex = Math.min(anchorIndex, targetIndex)
  const endIndex = Math.max(anchorIndex, targetIndex)
  for (const row of tableData.value.slice(startIndex, endIndex + 1)) {
    nextSelection.add(row.date.getTime())
  }
  selectedRowDates.value = nextSelection
}

function toggleRowSelection(dateTime: number) {
  const nextSelection = new Set(selectedRowDates.value)
  if (nextSelection.has(dateTime)) {
    nextSelection.delete(dateTime)
  } else {
    nextSelection.add(dateTime)
  }
  selectedRowDates.value = nextSelection
  selectionAnchorDate.value = dateTime
}

async function handleEditFieldKeydown(event: KeyboardEvent, item: TableData) {
  if (!isEditing.value) return

  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    saveEditColumnWithKeyboard(event)
    return
  }

  if (event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
    await selectEditRowWithKeyboard(event, item)
    return
  }

  if (
    ['ArrowUp', 'ArrowDown'].includes(event.key) &&
    !(event.target instanceof HTMLSelectElement) &&
    !(
      event.target instanceof HTMLInputElement &&
      event.target.type === 'datetime-local'
    )
  ) {
    await selectEditRowWithKeyboard(event, item, false)
    return
  }

  if (!['Tab', 'Enter'].includes(event.key)) return

  const targetSeriesId = (event.target as HTMLElement).dataset.editSeriesId
  const isSelectedRow = targetSeriesId
    ? isCellInSelection(item.date.getTime(), targetSeriesId)
    : selectedRowDates.value.has(item.date.getTime())
  if (event.key === 'Tab' && !isSelectedRow) {
    return
  }

  const seriesSelector = selectionSeriesId.value
    ? `[data-edit-series-id="${CSS.escape(selectionSeriesId.value)}"]`
    : ''
  const selector = isSelectedRow
    ? `[data-edit-date="${item.date.toISOString()}"]${seriesSelector}[data-edit-field]`
    : '[data-edit-field]'
  const fields = Array.from(
    tableContainer.value?.querySelectorAll<HTMLElement>(selector) ?? [],
  )
  const fieldIndex = fields.indexOf(event.target as HTMLElement)
  if (fieldIndex < 0) return

  event.preventDefault()
  const offset = event.key === 'Tab' && event.shiftKey ? -1 : 1
  const nextIndex = fieldIndex + offset
  const nextField =
    fields[
      isSelectedRow ? (nextIndex + fields.length) % fields.length : nextIndex
    ]
  nextField?.focus({ preventScroll: true })
}

function saveEditColumnWithKeyboard(event: KeyboardEvent) {
  event.preventDefault()
  event.stopPropagation()
  const seriesId = (event.target as HTMLElement).dataset.editSeriesId
  if (seriesId) save(seriesId)
}

async function selectEditRowWithKeyboard(
  event: KeyboardEvent,
  item: TableData,
  extendSelection = true,
) {
  event.preventDefault()
  const currentIndex = tableData.value.findIndex(
    (row) => row.date.getTime() === item.date.getTime(),
  )
  const direction = event.key === 'ArrowDown' ? 1 : -1
  const nextIndex = currentIndex + direction * (isDateDescending.value ? -1 : 1)
  const nextRow = tableData.value[nextIndex]
  if (currentIndex < 0 || !nextRow) return

  if (extendSelection) {
    const targetSeriesId = (event.target as HTMLElement).dataset.editSeriesId
    const itemDate = item.date.getTime()
    const isSelected = targetSeriesId
      ? isCellInSelection(itemDate, targetSeriesId)
      : selectedRowDates.value.has(itemDate)
    if (!isSelected) {
      selectionAnchorDate.value = itemDate
      selectionSeriesId.value = targetSeriesId
    }
    selectionAnchorDate.value ??= itemDate
    selectRowRange(nextRow.date.getTime())
  }
  selected.value = nextRow

  await focusEditRow(
    event.target as HTMLElement,
    nextRow,
    getDisplayIndex(nextIndex),
  )
}

async function focusEditRow(
  target: HTMLElement,
  row: TableData,
  displayIndex: number,
) {
  const seriesId = target.dataset.editSeriesId
  const field = target.dataset.editField
  const selector =
    seriesId && field && canEditItem(row, seriesId)
      ? [
          `[data-edit-date="${row.date.toISOString()}"]`,
          `[data-edit-series-id="${CSS.escape(seriesId)}"]`,
          `[data-edit-field="${field}"]`,
        ].join('')
      : `tr[data-row-date="${row.date.toISOString()}"]`
  await nextTick()
  if (!tableContainer.value?.querySelector(selector)) {
    virtualTable.value?.scrollToIndex(displayIndex, 'start')
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve())
    })
    await nextTick()
  }
  const nextTarget = tableContainer.value?.querySelector<HTMLElement>(selector)
  nextTarget?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  nextTarget?.focus({ preventScroll: true })
}

function removeSeriesFromNewTableData(seriesId: string) {
  for (let i = newTableData.value.length - 1; i >= 0; i--) {
    if (newTableData.value[i][seriesId] !== undefined) {
      delete newTableData.value[i][seriesId]
      if (Object.keys(newTableData.value[i]).length === 1) {
        newTableData.value.splice(i, 1)
      }
    }
  }
}

function cleanupNewRows() {
  if (tableData.value.some((item) => item.isNewRow)) {
    tableData.value = tableData.value.filter((item) => !item.isNewRow)
  }
}

function stopEditTimeSeries(seriesId: string) {
  const index = editedSeriesIds.value.indexOf(seriesId)
  if (index > -1) {
    editedSeriesIds.value.splice(index, 1)
    if (editedSeriesIds.value.length === 0) {
      stopEdit()
    } else {
      removeSeriesFromNewTableData(seriesId)
    }
  }
}

function isEditingTimeSeries(seriesId: string) {
  if (seriesId === null) return false
  return editedSeriesIds.value.includes(seriesId)
}

function onUpdateItem(event: TableData, field: TableSeriesField) {
  const seriesId = Object.keys(event).find((key) => key !== 'date')
  if (seriesId === undefined) return

  const editedData = event[seriesId] as Partial<TableSeriesData>
  const sourceDate = event.date.getTime()
  const targetDates = isCellInSelection(sourceDate, seriesId)
    ? selectedRowDates.value
    : new Set([sourceDate])
  const rowsByDate = new Map(
    tableData.value.map((row) => [row.date.getTime(), row]),
  )
  const modifiedRowsByDate = new Map(
    newTableData.value.map((row, index) => [row.date.getTime(), index]),
  )

  for (const dateTime of targetDates) {
    const row = rowsByDate.get(dateTime)
    if (!row || !canEditItem(row, seriesId)) continue

    const modifiedIndex = modifiedRowsByDate.get(dateTime)
    const existingData =
      modifiedIndex === undefined
        ? row[seriesId]
        : newTableData.value[modifiedIndex][seriesId]
    const previousData =
      existingData === undefined || existingData instanceof Date
        ? {}
        : (existingData as Partial<TableSeriesData>)
    const updatedSeriesData = {
      ...previousData,
      [field]: editedData[field],
    }

    const modifiedRow: TableData = {
      date: row.date,
      [seriesId]: updatedSeriesData,
    }
    if (modifiedIndex === undefined) {
      modifiedRowsByDate.set(dateTime, newTableData.value.length)
      newTableData.value.push(modifiedRow)
    } else {
      newTableData.value[modifiedIndex] = {
        ...newTableData.value[modifiedIndex],
        [seriesId]: updatedSeriesData,
      }
    }
  }
}

function getEditableItem(item: TableData): TableData {
  const modifiedRow = newTableData.value.find(
    (row) => row.date.getTime() === item.date.getTime(),
  )
  return modifiedRow === undefined ? item : { ...item, ...modifiedRow }
}

function selectDateRow(scrollIntoView = false) {
  const selectedRow = getSelectedDateRow()
  if (selectedRow === undefined) return

  selected.value = selectedRow.item
  if (scrollIntoView) {
    isSelectedDateVisible.value = true
    nextTick(() => {
      virtualTable.value?.scrollToIndex(selectedRow.displayIndex, 'center')
      updateSelectedDateVisibility()
    })
  }
}

function scrollToLoadedBoundary(boundary: 'first' | 'last') {
  if (tableData.value.length === 0) return

  const dateIndex = boundary === 'first' ? 0 : tableData.value.length - 1

  virtualTable.value?.scrollToIndex(getDisplayIndex(dateIndex), 'start')
  updateSelectedDateVisibility()
}

function getSelectedDateRow() {
  const selectedDate = props.selectedDate
  if (selectedDate === undefined || tableData.value.length === 0) return

  const dates = tableData.value.map((item) => item.date)
  const dateIndex = findDateIndex(dates, selectedDate)
  const item = tableData.value[dateIndex]
  if (item === undefined) return

  return { item, displayIndex: getDisplayIndex(dateIndex) }
}

function updateSelectedDateVisibility() {
  if (!props.selectedDate || !tableScrollElement.value) {
    isSelectedDateVisible.value = true
    return
  }

  if (selectedDateVisibilityFrame !== undefined) {
    cancelAnimationFrame(selectedDateVisibilityFrame)
  }
  selectedDateVisibilityFrame = requestAnimationFrame(() => {
    selectedDateVisibilityFrame = undefined
    const scrollElement = tableScrollElement.value
    if (!scrollElement) return

    const selectedDateRow = getSelectedDateRow()
    if (selectedDateRow === undefined) {
      isSelectedDateVisible.value = true
      return
    }

    const selectedRow = scrollElement.querySelector<HTMLElement>(
      `tbody tr[data-row-date="${selectedDateRow.item.date.toISOString()}"]`,
    )
    const scrollBounds = scrollElement.getBoundingClientRect()
    const headerBottom =
      scrollElement.querySelector('thead')?.getBoundingClientRect().bottom ??
      scrollBounds.top
    updateSelectedDateButtonPosition(scrollBounds, headerBottom)
    if (!selectedRow) {
      const headerHeight = headerBottom - scrollBounds.top
      const firstVisibleIndex = Math.max(
        0,
        Math.floor(
          (scrollElement.scrollTop - headerHeight) / virtualItemHeight,
        ),
      )
      selectedDateDirection.value =
        selectedDateRow.displayIndex < firstVisibleIndex ? 'up' : 'down'
      selectedDateElevation.value = 1
      isSelectedDateVisible.value = false
      return
    }

    const rowBounds = selectedRow.getBoundingClientRect()
    if (rowBounds.top <= headerBottom) {
      selectedDateDirection.value = 'up'
      selectedDateElevation.value = Math.min(
        (headerBottom - rowBounds.top) / virtualItemHeight,
        1,
      )
      isSelectedDateVisible.value = false
    } else if (rowBounds.bottom >= scrollBounds.bottom) {
      selectedDateDirection.value = 'down'
      selectedDateElevation.value = Math.min(
        (rowBounds.bottom - scrollBounds.bottom) / virtualItemHeight,
        1,
      )
      isSelectedDateVisible.value = false
    } else {
      selectedDateElevation.value = 0
      isSelectedDateVisible.value = true
    }
  })
}

function updateSelectedDateButtonPosition(
  scrollBounds: DOMRect,
  headerBottom: number,
) {
  const containerBounds = tableContainer.value?.getBoundingClientRect()
  const dateColumnBounds = tableScrollElement.value
    ?.querySelector('th.table-date')
    ?.getBoundingClientRect()
  if (!containerBounds || !dateColumnBounds) return

  const dateCell = tableScrollElement.value?.querySelector(
    'tbody td.table-date',
  )
  const dateCellStyle = dateCell ? getComputedStyle(dateCell) : undefined
  selectedDateButtonStyle.value = {
    left: `${dateColumnBounds.left - containerBounds.left + 4}px`,
    width: `${Math.max(0, dateColumnBounds.width - 8)}px`,
    fontFamily: dateCellStyle?.fontFamily ?? 'inherit',
    fontSize: dateCellStyle?.fontSize ?? 'inherit',
    fontWeight: dateCellStyle?.fontWeight ?? 'inherit',
    fontStyle: dateCellStyle?.fontStyle ?? 'inherit',
    fontVariantNumeric: dateCellStyle?.fontVariantNumeric ?? 'inherit',
    lineHeight: dateCellStyle?.lineHeight ?? 'inherit',
    textAlign: dateCellStyle?.textAlign ?? 'start',
    paddingLeft: `${Math.max(0, Number.parseFloat(dateCellStyle?.paddingLeft ?? '0') - 5)}px`,
    paddingRight: `${Math.max(0, Number.parseFloat(dateCellStyle?.paddingRight ?? '0') - 5)}px`,
    '--selected-date-top': `${headerBottom - containerBounds.top}px`,
    '--selected-date-bottom': `${containerBounds.bottom - scrollBounds.bottom}px`,
  }
}

function handleTableScroll() {
  updateSelectedDateVisibility()
  const element = tableScrollElement.value
  if (
    !props.allowLoadMore ||
    !element ||
    isEditing.value ||
    props.isLoading ||
    props.isLoadingMore ||
    isWaitingForTableUpdate.value
  ) {
    return
  }

  const maxScrollTop = element.scrollHeight - element.clientHeight
  if (maxScrollTop <= 0) return

  const nearTop = element.scrollTop < paginationThreshold
  const nearBottom = maxScrollTop - element.scrollTop < paginationThreshold
  if (!nearTop && !nearBottom) return

  const isAtTop =
    nearTop && (!nearBottom || element.scrollTop <= maxScrollTop / 2)
  const dateSortOrder = sortBy.value.find((item) => item.key === 'date')?.order
  const direction: 'before' | 'after' =
    isAtTop === (dateSortOrder === 'asc') ? 'before' : 'after'

  if (isAtTop) hasPendingTopLoad = true
  emit('load-more-data', direction)
}
</script>

<style scoped>
.table-container {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 100%;
  width: 100%;
  height: 100%;
  min-height: 0;
  color: var(--ui-on-surface);
  background: var(--ui-surface);
}

.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 8px 16px;
  min-height: 56px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--ui-border);
}

.table-toolbar__heading,
.table-toolbar__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.table-toolbar__title {
  font-size: 0.875rem;
  font-weight: 600;
}

.table-toolbar__description {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.table-toolbar__badge {
  padding: 3px 7px;
  border-radius: var(--ui-radius-control);
  background: var(--ui-active);
  color: var(--ui-primary);
  font-size: 0.6875rem;
  font-weight: 500;
}

:deep(input[type='datetime-local']) {
  padding-top: 0;
  margin-left: -3px;
  font-size: 14px;
  letter-spacing: initial;
}

:deep(td:has(.table-cell-editable)) {
  padding: 0 !important;
}

.data-table {
  --v-table-row-height: 32px;
  display: flex;
  position: relative;
  flex: 1 1 0;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  height: auto;
  margin: auto;
  overflow-y: hidden;
  font-variant-numeric: tabular-nums;
}

.table-status-bar {
  display: flex;
  flex: 0 0 40px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 40px;
  min-height: 40px;
  max-height: 40px;
  box-sizing: border-box;
  padding: 0 12px;
  overflow: hidden;
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  color: rgba(var(--v-theme-on-surface), 0.7);
  font-size: 14px;
}

.table-status-bar__summary {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px 16px;
  min-width: 0;
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
}

.table-status-bar__summary > * {
  flex: 0 0 auto;
}

.table-status-bar__summary::-webkit-scrollbar {
  display: none;
}

.table-status-bar__date-range {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.table-status-bar__date-chip {
  display: inline-flex;
  align-items: center;
  gap: 0;
  height: 24px;
  min-height: 24px;
  padding-inline: 8px;
  font: inherit;
}

.table-status-bar__date-chip-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.table-status-bar__date-chip-action:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.table-status-bar__date-divider {
  align-self: stretch;
  width: 1px;
  margin-inline: 8px;
  background-color: currentColor;
  opacity: 0.4;
}

.table-date-return {
  position: absolute;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 4px;
  border: 1px solid rgb(var(--v-theme-primary));
  border-radius: 4px;
  color: rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 calc(3px * var(--selected-date-elevation))
    calc(8px * var(--selected-date-elevation))
    rgba(0, 0, 0, calc(0.24 * var(--selected-date-elevation)));
  font: inherit;
  cursor: pointer;
  transition: box-shadow 160ms ease;
}

.table-date-return time {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.table-date-return--up {
  top: var(--selected-date-top);
}

.table-date-return--down {
  bottom: var(--selected-date-bottom);
}

.table-date-return:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .table-date-return {
    transition: none;
  }
}

.table-status-bar__activity {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
}

.table-status-bar__keyboard-hint,
.table-status-bar__keyboard-hint > span {
  display: inline-flex;
  align-items: center;
}

.table-status-bar__keyboard-hint {
  gap: 10px;
}

.table-status-bar__keyboard-hint > span {
  line-height: 20px;
}

.table-status-bar__keyboard-hint kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 5px;
  margin-right: 3px;
  border: 1px solid color-mix(in srgb, currentColor 60%, transparent);
  border-radius: 4px;
  font-size: 11px;
  vertical-align: 0.15em;
}

@media (max-width: 600px) {
  .table-status-bar {
    gap: 4px;
    padding-inline: 8px;
  }

  .table-status-bar__summary {
    gap: 4px 8px;
  }
}

.data-table.hidden > svg {
  display: none;
}

.data-table.fullscreen {
  max-height: none;
}

.v-table__wrapper {
  width: 100%;
}

th.table-date {
  min-width: 24ch;
  width: 24ch;
  border-right: 1px solid var(--ui-border);
  align-items: center;
}

th.sticky-column {
  position: sticky;
  left: 0;
}

td.table-date {
  border-right: 1px solid var(--ui-border);
  align-items: center;
}

.table-date-content {
  display: flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
}

.table-row-checkbox {
  flex: 0 0 15px;
  width: 15px;
  height: 15px;
  accent-color: var(--ui-primary);
  cursor: pointer;
}

.table-row-checkbox:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: 2px;
}

td.sticky-column {
  position: sticky;
  left: 0;
  background-color: var(--ui-surface);
}

:deep(.v-select .v-select__selection-text) {
  overflow: unset;
  text-overflow: unset;
}

.v-table--fixed-header
  > .v-table__wrapper
  > table
  > thead
  > tr
  > th.sticky-column {
  z-index: 3;
}

:deep(tr.row-selectable) {
  user-select: none;
  -webkit-user-select: none;
}

:deep(tr.row-selectable input, tr.row-selectable select) {
  user-select: text;
  -webkit-user-select: text;
}

:deep(tr.row-selected > td),
:deep(td.cell-selected) {
  background: color-mix(in srgb, var(--ui-primary) 8%, var(--ui-surface));
}

:deep(td.cell-selected) {
  box-shadow: inset 2px 0 var(--ui-primary);
}

:deep(tr.row-selected .table-cell-editable),
:deep(td.cell-selected .table-cell-editable) {
  background: transparent;
}

.table-header {
  vertical-align: middle;
  height: inherit !important;
  max-width: 150px;
  padding-block: 8px !important;
  background: color-mix(
    in srgb,
    var(--ui-contrast) 3%,
    var(--ui-surface)
  ) !important;
  color: var(--ui-muted);
  font-size: 0.8125rem;
  font-weight: 500;
}

.table-header--editing {
  width: 1px;
}

.table-header-indicator {
  display: flex;
  min-height: 40px;
  flex-direction: column;
}

.table-header-indicator-text {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-grow: 1;
}

.table-sort-button {
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.table-header-indicator-color {
  height: 3px;
  width: 100%;
  margin-top: 6px;
  border-radius: 2px;
}

.table-header__actions {
  display: flex;
  flex-direction: row;
  justify-content: flex-end;
  gap: 4px;
}

.table-edit-fields {
  display: grid;
  grid-template-columns: 10ch 21ch 1fr;
  margin-top: 6px;
  color: var(--ui-muted);
  font-size: 0.75rem;
  font-weight: 400;
}

.table-edit-fields > span {
  padding-inline: 7px;
}

.table-edit-fields > span:first-child {
  text-align: right;
}

tr {
  background-color: var(--ui-surface);
}

tr.highlighted > td:first-child {
  box-shadow: inset 2px 0 var(--ui-primary);
}

tr.highlighted > td {
  background-color: color-mix(in srgb, var(--ui-primary) 8%, var(--ui-surface));
}
</style>
