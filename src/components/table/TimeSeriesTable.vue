<template>
  <div
    ref="tableContainer"
    class="table-container"
    @keydown.esc="deselectEditRows"
    @touchstart.passive="onTouchstart"
    @focusin="onFocusin"
    @focusout="hideTooltip('keyboard')"
  >
    <Tooltip v-if="activator" v-model:open="tooltip">
      <TooltipContent
        :id="tooltipId"
        :anchor="activator"
        :class="tooltipClasses"
      >
        <TableTooltip v-bind="tooltipItem" />
      </TooltipContent>
    </Tooltip>
    <div v-if="dateError" role="alert">{{ dateError }}</div>
    <UiTable
      ref="virtualTable"
      class="table-view"
      :table="table"
      virtualized
      sticky-first-column
      height="100%"
      :selectable="isEditing"
      :loading="isWaitingForTableUpdate || isLoadingMore"
      :cell-selected="isSeriesCellSelected"
      aria-label="Time series"
      @row-click="(row, event) => handleRowClick(event, row)"
      @row-mousedown="(row, event) => handleRowMouseDown(event, row)"
      @row-keydown="(row, event) => handleEditFieldKeydown(event, row)"
    >
      <template v-if="editableHeaders.length && !readOnlyMode" #toolbar>
        <div class="ui-table__heading">
          <span class="ui-table__title"
            >Time series
            <span v-if="isEditing" class="ui-table__badge">Editing</span>
          </span>
          <span class="ui-table__description">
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
        <div class="ui-table__actions">
          <template v-if="isEditing">
            <UiButton v-if="selectedRowDates.size" @click="clearSelected"
              >Clear selection</UiButton
            >
            <template v-if="editedSeriesIds.length > 1">
              <UiButton :disabled="savingSeriesIds.size > 0" @click="stopEdit"
                >Discard all</UiButton
              >
              <UiButton
                variant="filled"
                :disabled="!changedSeriesIds.size"
                :loading="savingSeriesIds.size > 0"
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
            <UiIcon name="mdi-pencil-outline" aria-hidden="true" />
            Edit data
          </UiButton>
        </div>
      </template>
      <template
        v-if="isEditing && nonEquidistantSeries.length"
        #header-actions-date
      >
        <UiTooltip
          :text="rowAdditionDisabledReason || 'Insert row before selected row'"
          side="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <span v-bind="tooltipProps">
              <UiIconButton
                :tooltip="false"
                icon="mdi-table-row-plus-before"
                label="Insert row before selected row"
                @click="addRowToTimeSeries(selected, 'before')"
                variant="text"
                size="sm"
                :disabled="rowAdditionDisabled"
              />
            </span>
          </template>
        </UiTooltip>
        <UiTooltip
          :text="rowAdditionDisabledReason || 'Insert row after selected row'"
          side="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <span v-bind="tooltipProps">
              <UiIconButton
                :tooltip="false"
                icon="mdi-table-row-plus-after"
                label="Insert row after selected row"
                @click="addRowToTimeSeries(selected, 'after')"
                variant="text"
                size="sm"
                :disabled="rowAdditionDisabled"
              />
            </span>
          </template>
        </UiTooltip>
      </template>
      <template
        v-for="column in editableHeaders"
        :key="column.key"
        #[`header-actions-${column.key}`]
      >
        <template v-if="!readOnlyMode">
          <template v-if="isEditingTimeSeries(column.key)">
            <UiButton
              @click="save(column.key)"
              :disabled="!canSaveTimeSeries(column.key)"
              :loading="isSavingTimeSeries(column.key)"
              variant="filled"
              >Save</UiButton
            >
            <UiButton
              :disabled="isSavingTimeSeries(column.key)"
              @click="stopEditTimeSeries(column.key)"
              >Cancel</UiButton
            >
          </template>
          <UiButton
            v-else
            @click="toggleEditTimeSeries(column.key)"
            :aria-label="`Edit ${column.title}`"
          >
            <UiIcon name="mdi-pencil-outline" aria-hidden="true" />
            Edit
          </UiButton>
        </template>
      </template>
      <template
        v-for="id in editedSeriesIds"
        :key="id"
        #[`header-details-${id}`]
      >
        <div class="ui-table__editor-group" aria-hidden="true">
          <span>Value</span>
          <span>Quality</span>
          <span>Comment</span>
        </div>
      </template>
      <template #cell-date="{ row }">
        <input
          v-if="isEditing && row.isNewRow"
          :defaultValue="toISOString(row.date)"
          @blur="updateNewRowDate(row, $event)"
          @keydown.up.stop
          @keydown.down.stop
          step="1"
          class="ui-table__input"
          aria-label="Date for new row"
          type="datetime-local"
          required
        />
        <span v-else class="table-date-value">{{
          d(row.date, 'tableDateTime')
        }}</span>
      </template>
      <template v-for="id in seriesIds" :key="id" #[`cell-${id}`]="{ row }">
        <TableCellEdit
          v-if="isEditing && canEditItem(row, id)"
          :id="id"
          :item="getEditableItem(row)"
          :modified="isCellModified(row, id)"
          :focused-field="
            isCellInSelection(row.date.getTime(), id) &&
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
        <TableCell
          v-show="!(isEditing && canEditItem(row, id))"
          :id="id"
          :item="row"
          @pointerenter="
            (event: PointerEvent) => onPointerenter(event, row[id])
          "
          @pointerleave="onPointerleave"
        />
      </template>
      <template #footer>
        <div class="table-status-bar" data-testid="table-status">
          <div class="table-status-bar__summary">
            <span v-if="!isEditing" data-testid="table-status-row-count">
              {{ tableData.length }}
              {{ tableData.length === 1 ? 'row' : 'rows' }}
              loaded
            </span>
            <span
              v-if="loadedDateRange && !isEditing"
              class="table-status-bar__date-range"
              data-testid="table-status-date-range"
              aria-label="Loaded date range"
            >
              <UiChip class="table-status-bar__date-chip" variant="tonal">
                <button
                  type="button"
                  class="table-status-bar__date-chip-action"
                  data-testid="jump-to-first-loaded-row"
                  aria-label="Jump to first loaded row"
                  @click="scrollToLoadedBoundary('first')"
                >
                  <UiIcon name="mdi-page-first" size="15px" />
                  <time :datetime="loadedDateRange.start.toISOString()">
                    {{ d(loadedDateRange.start, 'tableDateTime') }}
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
                    {{ d(loadedDateRange.end, 'tableDateTime') }}
                  </time>
                  <UiIcon name="mdi-page-last" size="15px" />
                </button>
              </UiChip>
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
                  {{
                    selectedRowDates.size > 0 ? 'cycle fields' : 'move fields'
                  }}
                </span>
                <span v-if="selectedRowDates.size === 0">
                  <kbd>{{ modKey }}</kbd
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
                    focusedEditField &&
                    canSaveTimeSeries(focusedEditField.seriesId)
                  "
                >
                  <kbd>{{ modKey }}</kbd
                  >+<kbd>Enter</kbd>: save column
                </span>
              </span>
            </template>
            <template v-else-if="props.isLoadingMore"
              >Loading more data</template
            >
            <template v-else-if="isWaitingForTableUpdate || props.isLoading">
              Updating table
            </template>
          </output>
        </div>
      </template>
    </UiTable>
    <UiTooltip
      v-if="props.selectedDate && !isSelectedDateVisible"
      text="Back to selected date"
      :side="selectedDateDirection === 'up' ? 'bottom' : 'top'"
    >
      <template #activator="{ props: tooltipProps }">
        <UiButton
          v-bind="tooltipProps"
          variant="outlined"
          class="table-date-return"
          :class="`table-date-return--${selectedDateDirection}`"
          :style="selectedDateButtonStyle"
          data-testid="return-to-selected-date"
          aria-label="Back to selected date"
          @click="selectDateRow(true)"
        >
          <time :datetime="props.selectedDate.toISOString()">
            {{ d(props.selectedDate, 'tableDateTime') }}
          </time>
          <UiIcon
            :name="
              selectedDateDirection === 'up' ? 'mdi-arrow-up' : 'mdi-arrow-down'
            "
            size="15px"
          />
        </UiButton>
      </template>
    </UiTooltip>
  </div>
</template>

<script setup lang="ts">
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { Tooltip, TooltipContent } from '@ui-sdk/vue/tooltip'
import { tooltipClasses } from '@/components/ui/tooltip/classes'
import { createLongPress } from '@/components/ui/tooltip/longPress'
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
  useId,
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
import {
  adjustTableHeaderColor,
  resolveChartColorContext,
} from '@/lib/table/adjustHeaderColor'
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
import { useAlertsStore } from '@/stores/alerts'
import { useUserSettingsStore } from '@/stores/userSettings'
import TableCellEdit from '@/components/table/TableCellEdit.vue'
import TableCell from '@/components/table/TableCell.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiTable from '@/components/ui/table/UiTable.vue'
import type { UiTableHandle } from '@/components/ui/table/types'
import { sortableTableFeatures } from '@/components/ui/table/features'
import {
  functionalUpdate,
  rowSelectionFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowSelectionState,
} from '@tanstack/vue-table'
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
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import type { PaginatedTimeSeriesPageUpdate } from '@/services/useTimeSeries'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { fromDisplayDateTimeInputValue } from '@/lib/date/timeZone'
import { useShortcutHint } from '@ui-sdk/vue/shortcuts'
import { useSystemTimeStore } from '@/stores/systemTime'

interface Props {
  config: ChartConfig
  series: Record<string, Series>
  settings: ChartsSettings['timeSeriesTable']
  isLoading: boolean
  isLoadingMore?: boolean
  allowLoadMore?: boolean
  selectedDate?: Date
  pageUpdate?: PaginatedTimeSeriesPageUpdate
  saveChanges?: (
    data: Record<string, TimeSeriesEvent[]>,
  ) => Promise<void> | void
}

const props = withDefaults(defineProps<Props>(), {
  isLoadingMore: false,
  allowLoadMore: false,
})
// ⌘ on Apple platforms, Ctrl elsewhere
const { text: modKey } = useShortcutHint('mod')

const emit = defineEmits(['change', 'update:isEditing', 'load-more-data'])

const store = useFewsPropertiesStore()
const configStore = useConfigStore()
const alertsStore = useAlertsStore()
const userSettings = useUserSettingsStore()
const { d } = useDisplayDateFormat()
const { name: themeName } = useTheme()
const flagColorResolver = shallowRef(createFlagColorResolver())
const systemTimeStore = useSystemTimeStore()
// The headers follow the lines of the chart: only the v5 engine adjusts them
const isChartV5 = computed(() => userSettings.chartEngine === 'v5')
const headerColorContrast = computed(() =>
  isChartV5.value ? userSettings.chartColorContrast : 'none',
)
// As in the v5 chart, which has a tinted Now line once FEWS has given the time
const hasFutureTint = computed(
  () => isChartV5.value && systemTimeStore.hasServerTime,
)
const headerColorContext = shallowRef(
  resolveChartColorContext(themeName.value, headerColorContrast.value),
)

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
const activator = ref<HTMLElement>()
const tooltipId = useId()
type TooltipSource = 'mouse' | 'touch' | 'keyboard'
let tooltipSource: TooltipSource | undefined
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
watch(
  [themeName, headerColorContrast, tableContainer, hasFutureTint],
  ([theme, colorContrast, element, futureTint]) => {
    headerColorContext.value = resolveChartColorContext(
      theme,
      colorContrast,
      element ?? undefined,
      futureTint,
    )
  },
  { immediate: true, flush: 'post' },
)
const tableScrollElement = ref<HTMLElement | null>(null)
const isSelectedDateVisible = ref(true)
const selectedDateDirection = ref<'up' | 'down'>('down')
const selectedDateButtonStyle = ref<Record<string, string>>({})
const virtualTable = ref<UiTableHandle | null>(null)
const virtualItemHeight = computed(() => virtualTable.value?.rowHeight ?? 32)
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

const features = tableFeatures({
  ...sortableTableFeatures,
  rowSelectionFeature,
})
const columns = computed<ColumnDef<typeof features, TableData>[]>(() =>
  tableHeaders.value.map((header) => ({
    id: header.key,
    header: header.title,
    accessorFn: (row) => row[header.key],
    enableSorting: header.sortable ?? false,
    sortFn: 'datetime',
    meta: {
      ui: {
        numeric: header.key !== 'date',
        accent: adjustTableHeaderColor(
          header.color,
          headerColorContext.value,
          tableContainer.value ?? undefined,
        ),
      },
    },
  })),
)
const sorting = computed(() =>
  sortBy.value.map(({ key, order }) => ({ id: key, desc: order === 'desc' })),
)
const rowSelection = computed<RowSelectionState>(() => {
  if (!isEditing.value) {
    return selected.value ? { [selected.value.date.toISOString()]: true } : {}
  }
  if (selectionSeriesId.value !== undefined) return {}
  return Object.fromEntries(
    [...selectedRowDates.value].map((date) => [
      new Date(date).toISOString(),
      true,
    ]),
  )
})
const table = useTable<typeof features, TableData>({
  features,
  columns,
  data: tableData,
  getRowId: (row) => row.date.toISOString(),
  enableSorting: computed(() => !isEditing.value),
  state: computed(() => ({
    sorting: sorting.value,
    rowSelection: rowSelection.value,
  })),
  onSortingChange: (updater) => {
    sortBy.value = functionalUpdate(updater, sorting.value).map(
      ({ id, desc }) => ({ key: id, order: desc ? 'desc' : 'asc' }),
    )
  },
  onRowSelectionChange: (updater) => {
    const next = functionalUpdate(updater, rowSelection.value)
    selectedRowDates.value = new Set(
      Object.keys(next)
        .filter((id) => next[id])
        .map((id) => new Date(id).getTime()),
    )
    selectionSeriesId.value = undefined
    updateActiveSelectedRow()
    selectionAnchorDate.value = selected.value?.date.getTime()
  },
})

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

watch(
  isEditing,
  (value) => {
    emit('update:isEditing', value)
  },
  { flush: 'sync' },
)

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
        tableScrollElement.value.scrollTop +=
          addedRowCount * virtualItemHeight.value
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
  tableScrollElement.value = virtualTable.value?.scrollElement ?? null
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
      tableScrollElement.value?.querySelector('th[data-column-id="date"]'),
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
  longPress.stop()
  stopDragSelection()
  if (selectedDateVisibilityFrame !== undefined) {
    cancelAnimationFrame(selectedDateVisibilityFrame)
  }
})

function showTooltip(
  element: HTMLElement,
  item: Partial<TableSeriesData>,
  source: TooltipSource,
) {
  if (!item.tooltip) return
  hideTooltip()
  activator.value = element
  tooltipSource = source
  tooltip.value = true
  tooltipItem.value = {
    flag: item.flag,
    flagName: store.getFlagName(item.flag ?? ''),
    flagSource: store.getFlagSourceName(item.flagSource),
    flagColor: item.flagColor,
    user: item.user,
    comment: item.comment,
  }
  if (source === 'keyboard') element.setAttribute('aria-describedby', tooltipId)
}

/** With a source, only hides a tooltip opened that way */
function hideTooltip(source?: TooltipSource) {
  if (source && source !== tooltipSource) return
  activator.value?.removeAttribute('aria-describedby')
  activator.value = undefined
  tooltipSource = undefined
  tooltip.value = false
}

// A tap also sends emulated mouse events, so mouseenter would open the tooltip
// on every tap; pointer events tell a finger from a mouse.
function onPointerenter(event: PointerEvent, item: TableData[string]) {
  if (event.pointerType === 'touch' || item instanceof Date) return
  showTooltip(event.currentTarget as HTMLElement, item, 'mouse')
}

function onPointerleave(event: PointerEvent) {
  if (event.pointerType !== 'touch') hideTooltip('mouse')
}

function getTooltipCell(target: EventTarget | null) {
  if (!(target instanceof Element)) return
  const element = target.closest<HTMLElement>('td[data-column-id]')
  const seriesId = element?.dataset.columnId
  const rowId = element?.closest('tr')?.dataset.rowId
  if (!element || !seriesId || !rowId) return

  const time = new Date(rowId).getTime()
  const row = tableData.value.find((row) => row.date.getTime() === time)
  const item = row?.[seriesId]
  if (!row || !item || item instanceof Date || !item.tooltip) return
  if (isEditing.value && canEditItem(row, seriesId)) return
  return { element, item }
}

let pressedCell: ReturnType<typeof getTooltipCell>
const longPress = createLongPress({
  open: () => {
    if (pressedCell) {
      showTooltip(pressedCell.element, pressedCell.item, 'touch')
    }
  },
  close: () => hideTooltip('touch'),
  isOpen: () => tooltip.value && tooltipSource === 'touch',
})

function onTouchstart(event: TouchEvent) {
  // A second finger must not replace the cell of the hold it cancels
  if (event.touches.length > 1) return
  pressedCell = getTooltipCell(event.target)
  if (pressedCell) longPress.props.onTouchstart(event)
}

// The table keeps one tab stop and the arrow keys move focus between cells
function onFocusin(event: FocusEvent) {
  const cell = getTooltipCell(event.target)
  if (
    cell?.element === event.target &&
    cell.element.matches(':focus-visible')
  ) {
    showTooltip(cell.element, cell.item, 'keyboard')
  }
}

function stopEdit() {
  dateError.value = ''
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

const savingSeriesIds = ref<Set<string>>(new Set())

function isSavingTimeSeries(seriesId: string) {
  return savingSeriesIds.value.has(seriesId)
}

function canSaveTimeSeries(seriesId: string) {
  return (
    isEditingTimeSeries(seriesId) &&
    !isSavingTimeSeries(seriesId) &&
    changedSeriesIds.value.has(seriesId)
  )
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

// Blocks edits to the locked series until the save settles
async function persistChanges(
  data: Record<string, TimeSeriesEvent[]>,
  lockedSeriesIds: string[],
) {
  if (!props.saveChanges) return true
  savingSeriesIds.value = new Set([
    ...savingSeriesIds.value,
    ...lockedSeriesIds,
  ])
  try {
    await props.saveChanges(data)
    return true
  } catch (error) {
    console.error('Failed to save time series edits:', error)
    alertsStore.addAlert({
      type: 'error',
      message: 'Failed to save time series edits.',
    })
    return false
  } finally {
    const nextSaving = new Set(savingSeriesIds.value)
    lockedSeriesIds.forEach((id) => nextSaving.delete(id))
    savingSeriesIds.value = nextSaving
  }
}

async function save(seriesId: string) {
  if (!canSaveTimeSeries(seriesId)) return
  const changes = getModifiedTimeSeriesData(seriesId)
  if (!(await persistChanges(changes, [seriesId]))) return
  stopEditTimeSeries(seriesId)
  emit('change', changes)
}

async function saveAllChanges() {
  if (!changedSeriesIds.value.size || savingSeriesIds.value.size) return
  const changes: ReturnType<typeof tableDataToTimeSeries> = {}
  for (const id of changedSeriesIds.value) {
    Object.assign(changes, getModifiedTimeSeriesData(id))
  }
  // Unchanged series are locked too, as their edit state is closed afterwards
  if (!(await persistChanges(changes, [...editedSeriesIds.value]))) return
  stopEdit()
  emit('change', changes)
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
    tableData.value = [...tableData.value, newRow]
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
  tableData.value = [...tableData.value]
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

function isSeriesCellSelected(item: TableData, columnId: string) {
  return (
    isEditing.value &&
    selectionSeriesId.value === columnId &&
    selectedRowDates.value.has(item.date.getTime())
  )
}

const dateError = ref('')

function updateNewRowDate(item: TableData, event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  dateError.value = ''
  const date = fromDisplayDateTimeInputValue(input.value)
  const previous = item.date.getTime()
  const next = date.getTime()
  if (previous === next) return
  if (!input.validity.valid || !Number.isFinite(next)) {
    dateError.value =
      'Enter a valid date and time. The previous date was restored.'
  } else if (tableData.value.some((row) => row.date.getTime() === next)) {
    dateError.value =
      'A row already exists at that time. The previous date was restored.'
  }
  if (dateError.value) {
    input.value = toISOString(item.date)
    return
  }

  const staged = newTableData.value.find(
    (row) => row.date.getTime() === previous,
  )
  if (staged) staged.date = date
  item.date = date
  if (selectedRowDates.value.has(previous)) {
    selectedRowDates.value = new Set(
      [...selectedRowDates.value].map((time) =>
        time === previous ? next : time,
      ),
    )
  }
  if (selectionAnchorDate.value === previous) selectionAnchorDate.value = next
  tableData.value = [...tableData.value]
}

function isDateCellTarget(target: Element) {
  return (
    !!target.closest('td[data-column-id="date"]') &&
    !target.closest('input, select, textarea, button')
  )
}

function handleRowClick(e: MouseEvent, item: TableData) {
  if (suppressRowClick) {
    e.preventDefault()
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

  e.preventDefault()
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
    ?.closest<HTMLElement>('tr[data-row-id]')
  if (!row?.dataset.rowId || !scrollElement.contains(row)) return

  const dateTime = new Date(row.dataset.rowId).getTime()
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
  if (seriesId) void save(seriesId)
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
      : `tr[data-row-id="${row.date.toISOString()}"]`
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
  if (seriesId === undefined || isSavingTimeSeries(seriesId)) return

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
      `tbody tr[data-row-id="${selectedDateRow.item.date.toISOString()}"]`,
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
          (scrollElement.scrollTop - headerHeight) / virtualItemHeight.value,
        ),
      )
      selectedDateDirection.value =
        selectedDateRow.displayIndex < firstVisibleIndex ? 'up' : 'down'
      isSelectedDateVisible.value = false
      return
    }

    const rowBounds = selectedRow.getBoundingClientRect()
    if (rowBounds.top <= headerBottom) {
      selectedDateDirection.value = 'up'
      isSelectedDateVisible.value = false
    } else if (rowBounds.bottom >= scrollBounds.bottom) {
      selectedDateDirection.value = 'down'
      isSelectedDateVisible.value = false
    } else {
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
    ?.querySelector('th[data-column-id="date"]')
    ?.getBoundingClientRect()
  if (!containerBounds || !dateColumnBounds) return

  const dateCell = tableScrollElement.value?.querySelector(
    'tbody td[data-column-id="date"]',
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
  hideTooltip('touch')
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
}

.table-view {
  flex: 1 1 0;
  min-height: 0;
}

.table-date-value {
  white-space: nowrap;
}

.table-status-bar {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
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
  background: var(--ui-surface);
}

.table-date-return > :deep(span:first-child) {
  flex: 1;
  min-width: 0;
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
  margin-right: 3px;
  vertical-align: 0.15em;
}

@media (max-width: 600px) {
  .table-status-bar {
    gap: 4px;
  }

  .table-status-bar__summary {
    gap: 4px 8px;
  }
}
</style>
