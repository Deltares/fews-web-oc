<template>
  <div
    ref="tableContainer"
    class="table-container"
    :style="{ '--table-line-width': tableLineWidth }"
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
    <div v-if="dateError" role="alert">{{ t(dateError) }}</div>
    <UiTable
      ref="virtualTable"
      class="table-view"
      :table="table"
      virtualized
      sticky-first-column
      fit-columns
      :marks-room="hasMarksRoom"
      :sort-locked="isEditing"
      height="100%"
      :selectable="isEditing"
      :loading="isWaitingForTableUpdate || isLoadingMore"
      :cell-selected="isSeriesCellSelected"
      :aria-label="t('timeSeries.title')"
      @row-click="(row, event) => handleRowClick(event, row)"
      @row-mousedown="(row, event) => handleRowMouseDown(event, row)"
      @row-keydown="(row, event) => handleEditFieldKeydown(event, row)"
    >
      <template v-if="editableHeaders.length && !readOnlyMode" #toolbar>
        <div class="ui-table__heading">
          <span class="ui-table__title"
            >{{ t('timeSeries.title') }}
            <span v-if="isEditing" class="ui-table__badge">{{
              t('timeSeriesTable.editing')
            }}</span>
          </span>
          <span class="ui-table__description">
            <template v-if="selectedRowDates.size">
              {{
                selectionSeriesId
                  ? t('timeSeriesTable.cellsSelected', selectedRowDates.size)
                  : t('timeSeriesTable.rowsSelected', selectedRowDates.size)
              }}
            </template>
            <template v-else-if="isEditing">{{
              t('timeSeriesTable.staged')
            }}</template>
            <template v-else>{{ t('timeSeriesTable.selectToEdit') }}</template>
          </span>
        </div>
        <div class="ui-table__actions">
          <template v-if="isEditing">
            <UiButton v-if="selectedRowDates.size" @click="clearSelected">{{
              t('common.clearSelection')
            }}</UiButton>
            <template v-if="editedSeriesIds.length > 1">
              <UiButton
                :disabled="savingSeriesIds.size > 0"
                @click="stopEdit"
                >{{ t('timeSeriesTable.discardAll') }}</UiButton
              >
              <span
                v-if="unsavedTotal"
                class="table-unsaved-count"
                data-testid="unsaved-total"
                >{{
                  t('timeSeriesTable.notSaved', { count: unsavedTotal })
                }}</span
              >
              <output
                v-if="invalidTotal"
                class="table-unsaved-count"
                data-testid="values-not-number-total"
                >{{
                  t('timeSeriesTable.valuesNotNumber', invalidTotal)
                }}</output
              >
              <UiButton
                variant="filled"
                :disabled="!changedSeriesIds.size || invalidTotal > 0"
                :loading="savingSeriesIds.size > 0"
                @click="saveAllChanges"
              >
                {{ t('timeSeriesTable.saveAll') }}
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
            {{ t('timeSeriesTable.editData') }}
          </UiButton>
        </div>
      </template>
      <template
        v-for="group in headerGroups"
        :key="group.id"
        #[`header-${group.id}`]
      >
        <TableHeaderName
          group
          :title="group.title"
          :suffix="group.suffix"
          :full-name="group.label"
          :min-length="group.minLength"
          :tab-stop="headerNameTabStop === group.id"
          @focus="focusedHeaderName = group.id"
        />
      </template>
      <template
        v-for="header in seriesHeaders"
        :key="header.key"
        #[`header-${header.key}`]
      >
        <TableColumnHeader
          :title="header.title"
          :full-name="header.fullName"
          :width="columnWidths.get(header.key)"
          :starts-group="header.startsGroup"
          :notes="headerNotes.get(header.key)"
          :tab-stop="headerNameTabStop === header.key"
          @focus="focusedHeaderName = header.key"
        />
      </template>
      <template
        v-if="isEditing && nonEquidistantSeries.length"
        #header-actions-date
      >
        <UiTooltip
          :text="rowAdditionDisabledReason || t('timeSeriesTable.insertBefore')"
          side="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <span v-bind="tooltipProps">
              <UiIconButton
                :tooltip="false"
                icon="mdi-table-row-plus-before"
                :label="t('timeSeriesTable.insertBefore')"
                @click="addRowToTimeSeries(highlightedRow, 'before')"
                variant="text"
                size="sm"
                :disabled="rowAdditionDisabled"
              />
            </span>
          </template>
        </UiTooltip>
        <UiTooltip
          :text="rowAdditionDisabledReason || t('timeSeriesTable.insertAfter')"
          side="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <span v-bind="tooltipProps">
              <UiIconButton
                :tooltip="false"
                icon="mdi-table-row-plus-after"
                :label="t('timeSeriesTable.insertAfter')"
                @click="addRowToTimeSeries(highlightedRow, 'after')"
                variant="text"
                size="sm"
                :disabled="rowAdditionDisabled"
              />
            </span>
          </template>
        </UiTooltip>
      </template>
      <template
        v-for="column in readOnlyMode ? [] : editableHeaders"
        :key="column.key"
        #[`header-actions-${column.key}`]
      >
        <template v-if="isEditingTimeSeries(column.key)">
          <span
            v-if="unsavedCounts.get(column.key)"
            class="table-unsaved-count"
            data-testid="unsaved-count"
            >{{
              t('timeSeriesTable.notSaved', {
                count: unsavedCounts.get(column.key),
              })
            }}</span
          >
          <output
            v-if="rowsWithoutValue.get(column.key)"
            class="table-unsaved-count"
            data-testid="rows-without-value"
            >{{
              t(
                'timeSeriesTable.rowsWithoutValue',
                rowsWithoutValue.get(column.key) ?? 0,
              )
            }}</output
          >
          <output
            v-if="invalidCounts.get(column.key)"
            class="table-unsaved-count"
            data-testid="values-not-number"
            >{{
              t(
                'timeSeriesTable.valuesNotNumber',
                invalidCounts.get(column.key) ?? 0,
              )
            }}</output
          >
          <UiButton
            @click="save(column.key)"
            :disabled="!canSaveTimeSeries(column.key)"
            :loading="isSavingTimeSeries(column.key)"
            variant="filled"
            >{{ t('timeSeriesTable.save') }}</UiButton
          >
          <UiButton
            :disabled="isSavingTimeSeries(column.key)"
            @click="stopEditTimeSeries(column.key)"
            >{{ t('common.cancel') }}</UiButton
          >
        </template>
        <UiButton
          v-else
          @click="toggleEditTimeSeries(column.key)"
          :aria-label="
            t('timeSeriesTable.editSeries', {
              name: column.fullName ?? column.title,
            })
          "
        >
          <UiIcon name="mdi-pencil-outline" aria-hidden="true" />
          {{ t('timeSeriesTable.edit') }}
        </UiButton>
      </template>
      <template
        v-for="id in editedSeriesIds"
        :key="id"
        #[`header-details-${id}`]
      >
        <div
          class="ui-table__editor-group"
          aria-hidden="true"
          :style="{ gridTemplateColumns: editorColumns.get(id) }"
        >
          <span>{{ t('timeSeriesTable.field.value') }}</span>
          <span>{{ t('timeSeriesTable.field.quality') }}</span>
          <span>{{ t('timeSeriesTable.field.comment') }}</span>
        </div>
      </template>
      <template #cell-date="{ row }">
        <TableDateField
          v-if="isEditing && row.isNewRow"
          :date="row.date"
          :readonly="isRowBeingSaved(row)"
          @commit="updateNewRowDate(row, $event)"
        />
        <template v-else>
          <!-- One line: the strip for the labels stays next to the date -->
          <span class="table-date-cell">
            <span class="table-date-value">{{
              d(row.date, 'tableDateTime')
            }}</span>
            <TableDateMarks
              v-if="timeStripLabels.length"
              :lines="timeRowLines.get(row.date.toISOString())"
              :note="timeRowTexts.get(row.date.toISOString())"
              :strip="timeStripLabels"
              :inset="isEditing"
            />
          </span>
        </template>
      </template>
      <template v-for="id in seriesIds" :key="id" #[`cell-${id}`]="{ row }">
        <TableCellEdit
          v-if="isEditing && canEditItem(row, id)"
          :id="id"
          :item="getEditableItem(row)"
          :modified="isCellModified(row, id)"
          :value-missing="isValueMissing(getEditableItem(row), row, id)"
          :saving="isSavingTimeSeries(id)"
          :columns="editorColumns.get(id)"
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
            (event: PointerEvent) => onPointerenter(event, row, id)
          "
          @pointerleave="onPointerleave"
        />
      </template>
      <!-- Where the loaded rows end is not where the data ends -->
      <template v-if="edgeNotes.top" #before-rows>
        <span class="table-edge-note" data-testid="table-edge-top">{{
          edgeNotes.top
        }}</span>
      </template>
      <template v-if="edgeNotes.bottom" #after-rows>
        <span class="table-edge-note" data-testid="table-edge-bottom">{{
          edgeNotes.bottom
        }}</span>
      </template>
      <template #marks="{ headerHeight }">
        <UiScrollMarks
          v-model:shown="hasScrollMarks"
          :aria-label="t('timeSeriesTable.sections.label')"
          :sections="scrollSections"
          :list="scrollMarksList"
          :inset="headerHeight"
        />
      </template>
      <template #footer>
        <div
          class="table-status-bar"
          :class="{ 'table-status-bar--editing': isEditing }"
          data-testid="table-status"
        >
          <div class="table-status-bar__summary">
            <span
              v-if="!isEditing"
              class="table-status-bar__count"
              data-testid="table-status-row-count"
            >
              {{ t('timeSeriesTable.rows', tableData.length)
              }}<span class="table-status-bar__wide">{{
                ` ${t('timeSeriesTable.loaded')}`
              }}</span>
            </span>
            <fieldset
              v-if="loadedDateRange && !isEditing"
              class="table-status-bar__date-range"
              data-testid="table-status-date-range"
            >
              <legend class="tw:sr-only">
                {{ t('timeSeriesTable.loadedRange') }}
              </legend>
              <UiChip class="table-status-bar__date-chip" variant="tonal">
                <button
                  type="button"
                  class="table-status-bar__date-chip-action"
                  data-testid="jump-to-first-loaded-row"
                  @click="scrollToLoadedBoundary('first')"
                >
                  <UiIcon name="mdi-page-first" size="15px" />
                  <span class="tw:sr-only"
                    >{{ t('timeSeriesTable.firstRow') }}:
                  </span>
                  <time
                    class="table-status-bar__date"
                    :datetime="loadedDateRange.start.toISOString()"
                  >
                    <span class="table-status-bar__wide">{{
                      d(loadedDateRange.start, 'tableDateTime')
                    }}</span>
                    <span class="table-status-bar__medium">{{
                      d(loadedDateRange.start, 'shortDateTime')
                    }}</span>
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
                  @click="scrollToLoadedBoundary('last')"
                >
                  <span class="tw:sr-only"
                    >{{ t('timeSeriesTable.lastRow') }}:
                  </span>
                  <time
                    class="table-status-bar__date"
                    :datetime="loadedDateRange.end.toISOString()"
                  >
                    <span class="table-status-bar__wide">{{
                      d(loadedDateRange.end, 'tableDateTime')
                    }}</span>
                    <span class="table-status-bar__medium">{{
                      d(loadedDateRange.end, 'shortDateTime')
                    }}</span>
                  </time>
                  <UiIcon name="mdi-page-last" size="15px" />
                </button>
              </UiChip>
            </fieldset>
            <fieldset v-if="timeTargets.length" class="table-status-bar__jumps">
              <legend class="tw:sr-only">
                {{ t('timeSeriesTable.jumps') }}
              </legend>
              <UiTooltip
                v-for="target in timeTargets"
                :key="target.id"
                :text="getTimeTargetHint(target)"
                side="top"
              >
                <template #activator="{ props: tooltipProps }">
                  <UiChip
                    class="table-status-bar__date-chip"
                    variant="tonal"
                    :disabled="target.rowIndex === undefined"
                  >
                    <!-- Not `disabled`: its hint says why, also with the keyboard -->
                    <button
                      v-bind="tooltipProps"
                      type="button"
                      class="table-status-bar__date-chip-action"
                      :data-testid="timeTargetTestIds[target.id]"
                      :aria-disabled="
                        target.rowIndex === undefined ? 'true' : undefined
                      "
                      @click="jumpToTime(target)"
                    >
                      <UiIcon
                        v-if="target.id === 'selected'"
                        :name="selectedDateIcon"
                        size="15px"
                      />
                      <time
                        v-if="target.id === 'selected'"
                        :datetime="target.time.toISOString()"
                        >{{ target.text }}</time
                      >
                      <template v-else>{{ target.text }}</template>
                    </button>
                  </UiChip>
                </template>
              </UiTooltip>
            </fieldset>
            <TableToCheck
              v-if="toCheck.isShown.value"
              v-model:kinds="toCheck.kinds.value"
              :count="toCheck.count.value"
              :position="toCheck.position.value"
              :counts="toCheck.counts.value"
              :stop-text="toCheck.stopText.value"
              :more-rows="moreRows.before || moreRows.after"
              @step="toCheck.step"
            />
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
                    selectedRowDates.size > 0
                      ? t('timeSeriesTable.keys.cycleFields')
                      : t('timeSeriesTable.keys.moveFields')
                  }}
                </span>
                <span v-if="selectedRowDates.size === 0">
                  <kbd>{{ modKey }}</kbd>+{{
                    t('timeSeriesTable.keys.selectCells')
                  }}
                </span>
                <span v-if="selectedRowDates.size > 0">
                  <kbd>Shift</kbd>+<kbd>Up</kbd> / <kbd>Down</kbd>:
                  {{
                    selectedRowDates.size === 1
                      ? t('timeSeriesTable.keys.extendSelection')
                      : t('timeSeriesTable.keys.adjustSelection')
                  }}
                </span>
                <span v-if="selectedRowDates.size > 0">
                  <kbd>Esc</kbd>: {{ t('timeSeriesTable.keys.deselectRows') }}
                </span>
                <span
                  v-if="
                    focusedEditField &&
                    canSaveTimeSeries(focusedEditField.seriesId)
                  "
                >
                  <kbd>{{ modKey }}</kbd>+<kbd>Enter</kbd>:
                  {{ t('timeSeriesTable.keys.saveColumn') }}
                </span>
              </span>
            </template>
            <template v-else-if="activityText">
              <UiIcon
                class="table-status-bar__activity-icon"
                name="mdi-sync"
                size="15px"
              />
              <span class="table-status-bar__activity-text">{{
                activityText
              }}</span>
            </template>
          </output>
        </div>
      </template>
    </UiTable>
  </div>
</template>

<script setup lang="ts">
import { systemTimeAuthority } from '@/services/system-time'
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
  toRaw,
  useId,
  watch,
} from 'vue'
import { useTheme } from '@/services/useTheme'
import { useDensity } from '@/services/useDensity'
import { watchDebounced } from '@vueuse/core'
import TableTooltip from './TableTooltip.vue'
import { hasCellValue } from '@/lib/table/cellMark'
import TableHeaderName from './TableHeaderName.vue'
import TableColumnHeader from './TableColumnHeader.vue'
import { tableCellColumnsKey, tableCellPlacesKey } from './tableCellColumns'
import {
  CellKind,
  createTableCells,
  findGap,
  getFixedStep,
  getRunPosition,
  getSeriesRange,
  type FlagRun,
  type SeriesCells,
  type SeriesGap,
} from '@/lib/table/seriesCells'
import type { TableHeaderNote } from './tableHeaderNote'
import {
  getColumnWidth,
  getEditorColumns,
  getValuesWidth,
  useColumnFormats,
} from './useColumnFormats'
import { getColumnNameLength, getTwoLineLength } from '@/lib/table/headerLines'
import {
  createSeriesLookup,
  getSeriesName,
  getSeriesUnit,
} from '@/lib/series/seriesHeaderName'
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
import TableDateField from './TableDateField.vue'
import TableDateMarks from '@/components/table/TableDateMarks.vue'
import TableToCheck from '@/components/table/TableToCheck.vue'
import { useTableToCheck } from './useTableToCheck'
import { useTableSections } from './useTableSections'
import {
  UiScrollMarks,
  type UiScrollMarksList,
} from '@/components/ui/scroll-marks'
import { highlightCell } from './highlightCell'
import { isInvalidValue } from '@/lib/input/valueInput'
import type { TableProblem } from '@/lib/table/problems'
import { useDefinedShortcut } from '@/services/useShortcut'
import { useTableTimes, type TableTimeTarget } from './useTableTimes'
import {
  findLastValueRowIndex,
  findNearestRowIndex,
  findRowIndexAt,
  getOpeningRow,
  getScrollShift,
  getShownScroll,
  getSingleT0,
  type HiddenTablePosition,
  isOtherTable,
} from '@/lib/table/tablePosition'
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
  createTableCellTexts,
  flagEditTexts,
  tableCellTextsKey,
} from './tableCellTexts'
import { getDateWithMinutesOffset, getMidpointOfDates } from '@/lib/date'
import { type ChartsSettings } from '@/lib/topology/componentSettings'
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import type { PaginatedTimeSeriesPageUpdate } from '@/services/useTimeSeries'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useShortcutHint } from '@ui-sdk/vue/shortcuts'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useI18n } from 'vue-i18n'

interface Props {
  config: ChartConfig
  series: Record<string, Series>
  settings: ChartsSettings['timeSeriesTable']
  isLoading: boolean
  isLoadingMore?: boolean
  allowLoadMore?: boolean
  /**
   * The sides at which the service has or expects more rows. Without it,
   * a table that loads more rows expects them at both sides.
   */
  canLoadMore?: { before: boolean; after: boolean }
  selectedDate?: Date
  /**
   * The runs of the run line. When they have one T0, the table marks it with
   * a line; with several runs there is no single T0 to mark.
   */
  runs?: readonly { t0: Date }[]
  pageUpdate?: PaginatedTimeSeriesPageUpdate
  saveChanges?: (
    data: Record<string, TimeSeriesEvent[]>,
  ) => Promise<void> | void
}

const props = withDefaults(defineProps<Props>(), {
  isLoadingMore: false,
  allowLoadMore: false,
  canLoadMore: undefined,
})
// ⌘ on Apple platforms, Ctrl elsewhere
const { text: modKey } = useShortcutHint('mod')

const emit = defineEmits(['change', 'update:isEditing', 'load-more-data'])

const store = useFewsPropertiesStore()
const configStore = useConfigStore()
const alertsStore = useAlertsStore()
const userSettings = useUserSettingsStore()
const { d } = useDisplayDateFormat()
const { t } = useI18n()
const { name: themeName } = useTheme()
const systemTimeStore = useSystemTimeStore()
const { name: densityName } = useDensity()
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

provide(tableCellTextsKey, createTableCellTexts(t))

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
/** The number of cells with a change that is not saved, for each series */
const unsavedCounts = computed(() => {
  const counts = new Map<string, number>()
  if (newTableData.value.length === 0) return counts
  const originalRows = new Map(
    tableData.value.map((row) => [row.date.getTime(), row]),
  )
  for (const row of newTableData.value) {
    const originalRow = originalRows.get(row.date.getTime())
    for (const seriesId of editedSeriesIds.value) {
      if (hasEditedSeriesChanges(row, originalRow, seriesId)) {
        counts.set(seriesId, (counts.get(seriesId) ?? 0) + 1)
      }
    }
  }
  return counts
})
/**
 * The values that are typed and are no number, for each series: "12,5" or
 * "12abc". Nothing is made of them: Save is off until they are corrected.
 */
const invalidCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const row of newTableData.value) {
    for (const seriesId of editedSeriesIds.value) {
      const data = row[seriesId]
      if (!data || data instanceof Date || !isInvalidValue(data.y)) continue
      counts.set(seriesId, (counts.get(seriesId) ?? 0) + 1)
    }
  }
  return counts
})
const invalidTotal = computed(() => {
  let total = 0
  for (const count of invalidCounts.value.values()) total += count
  return total
})
/** The longest name in the list of qualities, in the language of the app */
const qualityLength = computed(() =>
  Math.max(...Object.values(flagEditTexts).map((key) => t(key).length)),
)
/**
 * The widths of the fields of a series that is edited: the value as wide as
 * the longest number of the column or one that is typed, the quality as wide
 * as its longest name, and 20 characters or more for the comment.
 */
const editorColumns = computed(() => {
  const columns = new Map<string, string>()
  for (const id of editedSeriesIds.value) {
    let valueLength = columnFormats.value.get(id)?.valueLength ?? 1
    for (const row of newTableData.value) {
      const datum = row[id]
      if (!datum || datum instanceof Date) continue
      // A field holds a number, or the text that is being typed
      const typed: unknown = datum.y
      if (typeof typed !== 'number' && typeof typed !== 'string') continue
      valueLength = Math.max(valueLength, `${typed}`.length)
    }
    columns.set(id, getEditorColumns(valueLength, qualityLength.value))
  }
  return columns
})
/**
 * A cell the series has no event for: in a row that is new, or at a time of
 * another series. It becomes an event when a value is saved for it.
 */
function isCellWithoutEvent(
  row: TableData,
  originalRow: TableData | undefined,
  seriesId: string,
) {
  return !!row.isNewRow || originalRow?.[seriesId] === undefined
}
/**
 * A comment or a flag in such a cell, and no value, is not saved: FEWS has
 * no event without a value at a time of its own. The cell and the header
 * of the column say so.
 */
function isValueMissing(
  row: TableData,
  originalRow: TableData | undefined,
  seriesId: string,
) {
  if (!isCellWithoutEvent(row, originalRow, seriesId)) return false
  const data = row[seriesId]
  if (!data || data instanceof Date) return false
  return (
    isEmptyValue(data.y) && (!!data.comment?.trim() || data.flagEdit != null)
  )
}
const rowsWithoutValue = computed(() => {
  const counts = new Map<string, number>()
  const { rowOfTime } = tableCells.value
  for (const row of newTableData.value) {
    const original = tableData.value[rowOfTime.get(row.date.getTime()) ?? -1]
    for (const seriesId of editedSeriesIds.value) {
      if (isValueMissing(row, original, seriesId)) {
        counts.set(seriesId, (counts.get(seriesId) ?? 0) + 1)
      }
    }
  }
  return counts
})
const changedSeriesIds = computed(() => new Set(unsavedCounts.value.keys()))
const unsavedTotal = computed(() => {
  let total = 0
  for (const count of unsavedCounts.value.values()) total += count
  return total
})

function hasEditedSeriesChanges(
  row: TableData,
  originalRow: TableData | undefined,
  seriesId: string,
) {
  const data = row[seriesId]
  if (!data || data instanceof Date) return false
  // Without an event of the series there: only a value makes one
  if (isCellWithoutEvent(row, originalRow, seriesId)) {
    return !isEmptyValue(data.y)
  }
  const originalData = originalRow?.[seriesId]
  if (originalData instanceof Date) return false
  const fields: TableSeriesField[] = ['y', 'flagEdit', 'comment']
  return fields.some(
    (field) =>
      field in data &&
      (field === 'comment'
        ? (data.comment ?? '') !== (originalData?.comment ?? '')
        : !isSameValue(data[field], originalData?.[field])),
  )
}
/** A field that was typed in and emptied again holds '', not null */
function isEmptyValue(value: unknown) {
  return value === null || value === undefined || value === ''
}
function isSameValue(value: unknown, original: unknown) {
  return value === original || (isEmptyValue(value) && isEmptyValue(original))
}
const tableHeaders = ref<TableHeaders[]>([])
const editableHeaders = computed(() =>
  tableHeaders.value.filter((header) => header.editable),
)
const seriesHeaders = computed(() =>
  tableHeaders.value.filter((header) => header.key !== 'date'),
)
/** The headers over the columns of series that share the start of their name */
const headerGroups = computed(() => {
  const groups = new Map<
    string,
    {
      id: string
      label: string
      title: string
      suffix: string
      minLength: number
    }
  >()
  for (const { group } of seriesHeaders.value) {
    if (!group || groups.has(group.id)) continue
    // The unit follows the name; it stays when the name is cut off
    const hasSuffix =
      group.label.length > group.title.length &&
      group.label.startsWith(group.title)
    groups.set(group.id, {
      id: group.id,
      label: group.label,
      title: hasSuffix ? group.title : group.label,
      suffix: hasSuffix ? group.label.slice(group.title.length).trim() : '',
      // A group is never cut off: it is as wide as two lines of it need
      minLength: getTwoLineLength(group.label),
    })
  }
  return [...groups.values()]
})
function hasShortName(header: TableHeaders) {
  return (
    (header.fullName !== undefined && header.fullName !== header.title) ||
    getColumnNameLength(header.title) !== undefined
  )
}
// The names in the header with a tooltip are one tab stop
const focusedHeaderName = ref<string>()
const headerNameTabStop = computed(() => {
  const ids = [
    ...headerGroups.value.map((group) => group.id),
    ...seriesHeaders.value.filter(hasShortName).map((header) => header.key),
  ]
  return focusedHeaderName.value !== undefined &&
    ids.includes(focusedHeaderName.value)
    ? focusedHeaderName.value
    : ids[0]
})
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
// The width of the table in view: the lines of T0 and Now are that long
const tableLineWidth = ref<string>()
const isSelectedDateVisible = ref(true)
const selectedDateDirection = ref<'up' | 'down'>('down')
const virtualTable = ref<UiTableHandle | null>(null)
const virtualItemHeight = computed(() => virtualTable.value?.rowHeight ?? 32)
const paginationThreshold = 100
let seriesDataLengths = new Map<string, number>()
let lastProcessedPageRevision = 0
let selectedDateVisibilityFrame: number | undefined
let selectedDateResizeObserver: ResizeObserver | undefined
// The user scrolled or jumped: from then on the table stays where it is
let hasUserMovedTable = false
// A scroll the table makes itself is going on, see `scrollOwn`
let isOwnScroll = false
let ownScrollFrame: number | undefined
let lastScrollTop = 0
let lastScrollLeft = 0
// A browser forgets the scroll position of a table that is not drawn: on
// another tab of the display, or in a panel that is hidden. Where the table
// stood while it could be seen, to put it back when it is shown again.
let seenPosition: HiddenTablePosition = {
  scrollTop: 0,
  scrollLeft: 0,
  times: [],
}
let isTableHidden = false
// The height of a row the table stands at its position for
let positionRowHeight = 0
// Now when the table opened, so it does not creep along with the clock. Set
// once there are rows and the time of FEWS is known.
let openedAt: number | undefined
const userMoveEvents = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const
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

const rowTimes = computed(() =>
  tableData.value.map((row) => row.date.getTime()),
)
const {
  rowLines: timeRowLines,
  rowTexts: timeRowTexts,
  stripLabels: timeStripLabels,
  targets: timeTargets,
} = useTableTimes({
  times: rowTimes,
  descending: isDateDescending,
  runs: () => props.runs,
  now: () => systemTimeStore.systemTime,
  selectedDate: () => props.selectedDate,
  rowId: (time) => new Date(time).toISOString(),
})
const timeTargetTestIds = {
  t0: 'jump-to-t0',
  now: 'jump-to-now',
  selected: 'return-to-selected-date',
}
const selectedDateIcon = computed(() => {
  if (isSelectedDateVisible.value) return 'mdi-clock-outline'
  return selectedDateDirection.value === 'up'
    ? 'mdi-arrow-up'
    : 'mdi-arrow-down'
})
const activityText = computed(() => {
  if (props.isLoadingMore) return t('timeSeriesTable.loadingMore')
  return isWaitingForTableUpdate.value || props.isLoading
    ? t('timeSeriesTable.updating')
    : ''
})

function getTimeTargetHint(target: TableTimeTarget) {
  return t(
    target.rowIndex === undefined
      ? 'timeSeriesTable.outsideRows'
      : 'timeSeriesTable.goTo',
    { name: target.hint },
  )
}

function jumpToTime(target: TableTimeTarget) {
  if (target.rowIndex === undefined) return
  hasUserMovedTable = true
  if (target.id === 'selected') {
    selectDateRow(true)
    return
  }
  virtualTable.value?.scrollToIndex(getDisplayIndex(target.rowIndex), 'center')
  updateSelectedDateVisibility()
}

function markUserMovedTable() {
  hasUserMovedTable = true
}

function isTableDrawn() {
  const element = tableScrollElement.value
  return !!element && element.clientHeight > 0 && element.clientWidth > 0
}

/**
 * The table is shown again after it was hidden. It stands where the user
 * left it, with the same row under their eyes; a browser does not let it
 * stand lower than its last row. So does a table that is being edited. Any
 * other table opens as a new one does: a time can have been selected
 * meanwhile.
 */
async function showTableAgain() {
  await nextTick()
  if (!isTableDrawn()) return
  const element = tableScrollElement.value
  if (!element || !isTableDrawn()) return
  isTableHidden = false
  positionRowHeight = virtualItemHeight.value
  const staysInPlace = hasUserMovedTable || isEditing.value
  const position = staysInPlace
    ? getShownScroll(seenPosition, {
        times: rowTimes.value,
        rowHeight: virtualItemHeight.value,
        descending: isDateDescending.value,
      })
    : { scrollTop: element.scrollTop, scrollLeft: seenPosition.scrollLeft }
  scrollOwn(() => {
    element.scrollTop = position.scrollTop
    element.scrollLeft = position.scrollLeft
  })
  openAtData()
  updateSelectedDateVisibility()
  endFirstLoad()
}

// Hidden until it is put back: what scrolls in between is not the user
function updateTableShown() {
  if (!isTableDrawn()) {
    isTableHidden = true
  } else if (isTableHidden) {
    void showTableAgain()
  }
}

/**
 * A scroll the table does itself, which is not the user moving it. It is
 * over when the table has been still for a few frames: the virtual rows can
 * correct the position once they are measured.
 */
function scrollOwn(scroll: () => void) {
  scroll()
  const element = tableScrollElement.value
  if (!element) return

  if (ownScrollFrame !== undefined) cancelAnimationFrame(ownScrollFrame)
  isOwnScroll = true
  let frameScrollTop = element.scrollTop
  let stillFrames = 0
  let frames = 0
  const step = () => {
    frames++
    stillFrames = element.scrollTop === frameScrollTop ? stillFrames + 1 : 0
    frameScrollTop = element.scrollTop
    if (stillFrames >= 3 || frames >= 30) {
      ownScrollFrame = undefined
      isOwnScroll = false
      return
    }
    ownScrollFrame = requestAnimationFrame(step)
  }
  ownScrollFrame = requestAnimationFrame(step)
}

/**
 * Opens the table where the data is: at the selected time, else at Now, else
 * at the last value. Until the user scrolls, so loading more rows or a
 * refresh does not move the table under their eyes.
 */
function openAtData() {
  if (hasUserMovedTable || isEditing.value) return
  // Nothing to open at yet; and Now is that of FEWS, not of this computer
  if (rowTimes.value.length === 0) return
  if (openedAt === undefined && isSystemTimeKnown.value) {
    openedAt = systemTimeStore.systemTime?.getTime()
  }
  const row = getOpeningRow({
    times: rowTimes.value,
    selectedTime: props.selectedDate?.getTime(),
    now: openedAt,
    lastValueRowIndex: findLastValueRowIndex(tableData.value, seriesIds.value),
    descending: isDateDescending.value,
  })
  if (!row) return
  const displayIndex = getDisplayIndex(row.index)
  nextTick(() => {
    scrollOwn(() => virtualTable.value?.scrollToIndex(displayIndex, 'center'))
    updateSelectedDateVisibility()
  })
}

// FEWS has given its time, or it cannot be asked and the clock of this
// computer is all there is
const isSystemTimeKnown = computed(
  () =>
    systemTimeStore.hasServerTime || systemTimeStore.syncError !== undefined,
)
watch(isSystemTimeKnown, (isKnown) => {
  if (isKnown) openAtData()
})
// The rows are measured after the table opened, e.g. higher rows for touch:
// the row it opened at is then somewhere else. A table the user has moved
// keeps the row it stands at.
watch(virtualItemHeight, (rowHeight) => {
  const previous = positionRowHeight
  positionRowHeight = rowHeight
  const element = tableScrollElement.value
  const staysInPlace = hasUserMovedTable || isEditing.value
  if (!staysInPlace || !element || isTableHidden || !isTableDrawn()) {
    openAtData()
    return
  }
  if (previous <= 0 || rowHeight <= 0 || previous === rowHeight) return
  const scrollTop = (element.scrollTop / previous) * rowHeight
  void nextTick(() => scrollOwn(() => (element.scrollTop = scrollTop)))
})
// All rows get another height at once with another density
watch(densityName, () => {
  requestAnimationFrame(() => {
    if (!isTableHidden && isTableDrawn()) virtualTable.value?.remeasure()
  })
})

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
type TableColumn = ColumnDef<typeof features, TableData>
function createColumn(header: TableHeaders): TableColumn {
  return {
    id: header.key,
    header: header.key === 'date' ? t('timeSeriesTable.date') : header.title,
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
  }
}
const columns = computed<TableColumn[]>(() => {
  const result: TableColumn[] = []
  const groupColumns = new Map<string, TableColumn[]>()
  for (const header of tableHeaders.value) {
    const column = createColumn(header)
    if (!header.group) {
      result.push(column)
      continue
    }
    let members = groupColumns.get(header.group.id)
    if (!members) {
      members = []
      groupColumns.set(header.group.id, members)
      result.push({
        id: header.group.id,
        header: header.group.label,
        columns: members,
      })
    }
    members.push(column)
  }
  return result
})
const columnFormats = useColumnFormats(tableData, seriesIds)
provide(
  tableCellColumnsKey,
  computed(
    () =>
      new Map(
        seriesHeaders.value.map((header) => [
          header.key,
          {
            decimals: columnFormats.value.get(header.key)?.decimals ?? 0,
            startsGroup: header.startsGroup ?? false,
            width: getValuesWidth(columnFormats.value.get(header.key)),
          },
        ]),
      ),
  ),
)
const columnWidths = computed(
  () =>
    new Map(
      seriesIds.value.map((id) => [
        id,
        getColumnWidth(columnFormats.value.get(id)),
      ]),
    ),
)
// Made once for all series, each time a time series arrives
const seriesLookup = computed(() => createSeriesLookup(props.series))

// The sides at which more rows can come: nothing is certain there yet
const moreRows = computed(() => ({
  before: props.allowLoadMore && (props.canLoadMore?.before ?? true),
  after: props.allowLoadMore && (props.canLoadMore?.after ?? true),
}))
const timeSteps = computed(
  () =>
    new Map(
      (props.config?.series ?? []).map((series) => [
        series.id,
        getFixedStep(props.series[series.dataResources[0]]?.header.timeStep),
      ]),
    ),
)
// What each cell is in its series: once for each update of the rows, not
// for each cell that is drawn
const tableCells = computed(() =>
  // The rows as they are: reading every cell through the reactive rows
  // takes several times as long, and the rows are replaced when they change
  createTableCells(toRaw(tableData.value), seriesIds.value, timeSteps.value),
)
// Where the table stands, for the shape of a run on the first row in view
const viewScrollTop = ref(0)
const firstRowInView = computed(() => getFirstRowAt(viewScrollTop.value))
function getFirstRowAt(scrollTop: number) {
  const count = tableData.value.length
  if (count === 0) return -1
  const top = scrollTop - (edgeNotes.value.top ? rowHeightInView() : 0)
  // A row counts as in view when most of it is: its shape can be seen
  const displayIndex = Math.min(
    Math.max(Math.ceil(top / rowHeightInView() - 0.3), 0),
    count - 1,
  )
  return isDateDescending.value ? count - 1 - displayIndex : displayIndex
}
function rowHeightInView() {
  return virtualItemHeight.value > 0 ? virtualItemHeight.value : 32
}
provide(tableCellPlacesKey, {
  cells: tableCells,
  descending: isDateDescending,
  firstRowInView,
})

/** The rows of each series with a change that is not saved */
const unsavedRows = computed(() => {
  const rows = new Map<string, number[]>()
  if (newTableData.value.length === 0) return rows
  const { rowOfTime } = tableCells.value
  for (const edited of newTableData.value) {
    const row = rowOfTime.get(edited.date.getTime())
    if (row === undefined) continue
    for (const seriesId of editedSeriesIds.value) {
      if (!hasEditedSeriesChanges(edited, tableData.value[row], seriesId)) {
        continue
      }
      const changed = rows.get(seriesId)
      if (changed) changed.push(row)
      else rows.set(seriesId, [row])
    }
  }
  return rows
})

/** The cell with the focus, as a row in date order and a column of a series */
function getFocusedPlace() {
  const active = document.activeElement
  if (!active || !tableScrollElement.value?.contains(active)) return undefined
  const displayIndex =
    active.closest<HTMLElement>('tr[data-index]')?.dataset.index
  const columnId =
    active.closest<HTMLElement>('td[data-column-id]')?.dataset.columnId
  if (displayIndex === undefined || columnId === undefined) return undefined
  return {
    row: getDisplayIndex(Number(displayIndex)),
    column: seriesIds.value.indexOf(columnId),
  }
}

function getRowsInView() {
  // Where the table stands now: a scroll is only told with the next frame
  const scrollTop = tableScrollElement.value?.scrollTop ?? 0
  const first = Math.max(getFirstRowAt(scrollTop), 0)
  const height = tableScrollElement.value?.clientHeight ?? 0
  const count = Math.max(Math.floor(height / rowHeightInView()) - 2, 0)
  const last = isDateDescending.value ? first - count : first + count
  return { first, last }
}

let stopCellHighlight: (() => void) | undefined
onUnmounted(() => stopCellHighlight?.())

function goToProblem(problem: TableProblem, row: number) {
  const table = virtualTable.value
  if (!table) return
  hasUserMovedTable = true
  const displayIndex = getDisplayIndex(row)
  table.focusCell(displayIndex, problem.seriesId, {
    align: 'center',
    // A cell that is edited: its value field
    control:
      isEditing.value && canEditItem(tableData.value[row], problem.seriesId),
  })
  stopCellHighlight?.()
  if (table.scrollElement) {
    stopCellHighlight = highlightCell(
      table.scrollElement,
      displayIndex,
      problem.seriesId,
    )
  }
}

const toCheck = useTableToCheck({
  rows: () => toRaw(tableData.value),
  seriesIds,
  cells: tableCells,
  unsavedRows,
  descending: isDateDescending,
  focusedPlace: getFocusedPlace,
  rowsInView: getRowsInView,
  nameOf: (seriesId) => {
    const header = seriesHeaders.value.find(({ key }) => key === seriesId)
    return header?.fullName ?? header?.title ?? seriesId
  },
  formatTime: formatNoteTime,
  goTo: goToProblem,
})

/**
 * Whether F8 is for this table. With the focus in a table: that table.
 * Never out of a field elsewhere on the page that is typed in. Else the
 * first table on the page that is drawn and has something to check.
 */
function isTableForShortcut() {
  const container = tableContainer.value
  if (!container || !toCheck.isShown.value || !isTableDrawn()) return false
  const active = document.activeElement
  const focusedTable = active?.closest('.table-container')
  if (focusedTable) return focusedTable === container
  if (active instanceof HTMLElement && isTypingField(active)) return false
  const tables = document.querySelectorAll<HTMLElement>('.table-container')
  const first = [...tables].find(
    (table) =>
      table.querySelector('.table-to-check') !== null &&
      table.checkVisibility(),
  )
  return first === container
}
function isTypingField(element: HTMLElement) {
  return (
    element.isContentEditable ||
    element.matches('input, textarea, select, [role="textbox"]')
  )
}
const toCheckShortcut = { allowInInput: true, when: isTableForShortcut }
useDefinedShortcut('table.nextToCheck', () => toCheck.step(1), toCheckShortcut)
useDefinedShortcut(
  'table.previousToCheck',
  () => toCheck.step(-1),
  toCheckShortcut,
)

// The marks along the rows: a day each, with T0 and Now
const hasScrollMarks = ref<boolean>()
const scrollSections = useTableSections({
  times: rowTimes,
  problems: toCheck.chosen,
  descending: isDateDescending,
  timeTargets,
})
const scrollMarksList = computed<UiScrollMarksList | null>(() => {
  const table = virtualTable.value
  if (!table) return null
  // A note above the rows, such as "Earlier rows not loaded", takes the room
  // of a row, which the table does not count with its rows
  const noteHeight = edgeNotes.value.top ? rowHeightInView() : 0
  const offsetOf = (index: number) => table.offsetOf(index) + noteHeight
  return {
    scroller: table.scrollElement,
    size: table.totalHeight + noteHeight,
    offsetOf,
    scrollToIndex: (index) => {
      hasUserMovedTable = true
      // The first row comes with the note above it
      table.scrollElement?.scrollTo({ top: index > 0 ? offsetOf(index) : 0 })
    },
    scrollBy: table.scrollBy,
  }
})

/**
 * The margin for the marks. The marks tell whether they are there once the
 * rows are drawn; a margin that comes then draws the table twice. Until
 * then: the rows are higher than the table, and there is more than one day.
 */
const hasMarksRoom = computed(() => {
  if (hasScrollMarks.value !== undefined) return hasScrollMarks.value
  const height = tableScrollElement.value?.clientHeight ?? 0
  return (
    height > 0 &&
    scrollSections.value.length > 1 &&
    tableData.value.length * rowHeightInView() > height
  )
})

const edgeNotes = computed(() => {
  if (tableData.value.length === 0) return {}
  const earlier = moreRows.value.before
    ? t('timeSeriesTable.earlierNotLoaded')
    : undefined
  const later = moreRows.value.after
    ? t('timeSeriesTable.laterNotLoaded')
    : undefined
  return isDateDescending.value
    ? { top: later, bottom: earlier }
    : { top: earlier, bottom: later }
})
// The note above the rows takes the room of a row. A table the user has
// moved keeps its rows where they are when it comes or goes.
watch(
  () => edgeNotes.value.top !== undefined,
  (hasNote) => {
    const element = tableScrollElement.value
    if (!element || !hasUserMovedTable || isTableHidden) return
    const scrollTop = element.scrollTop
    if (scrollTop <= 0) return
    const shift = hasNote ? rowHeightInView() : -rowHeightInView()
    void nextTick(() =>
      scrollOwn(() => (element.scrollTop = Math.max(0, scrollTop + shift))),
    )
  },
)

// The days a time alone is clear for: today, and the day of the one T0
const todayText = computed(() =>
  isSystemTimeKnown.value && systemTimeStore.systemTime
    ? d(systemTimeStore.systemTime, 'mediumDate')
    : undefined,
)
const thisYearText = computed(() =>
  systemTimeStore.systemTime ? d(systemTimeStore.systemTime, 'year') : '',
)
const t0DayText = computed(() => {
  const t0 = getSingleT0(props.runs)
  return t0 ? d(t0, 'mediumDate') : undefined
})
/**
 * A time in the header of a column, as short as it is clear: the time alone
 * on the day that is today and the day of T0, else with its date, and with
 * the year when that is another one.
 */
function formatNoteTime(time: number) {
  const days = new Set(
    [todayText.value, t0DayText.value].filter((day) => day !== undefined),
  )
  if (days.size === 1 && days.has(d(time, 'mediumDate'))) return d(time, 'time')
  return d(
    time,
    d(time, 'year') === thisYearText.value ? 'shortDateTime' : 'tableDateTime',
  )
}
const allFlaggedTexts = {
  doubtful: 'timeSeriesTable.allFlagged.doubtful',
  unreliable: 'timeSeriesTable.allFlagged.unreliable',
  'persistent-unreliable': 'timeSeriesTable.allFlagged.persistentUnreliable',
}
// The series the service has an answer for
const answeredIds = computed(
  () =>
    new Set(
      (props.config?.series ?? [])
        .filter((series) => props.series[series.dataResources[0]] !== undefined)
        .map((series) => series.id),
    ),
)
/**
 * What the header of a column says of all of its series: where its values
 * start or stop when that is not where the table does, and a flag that
 * every value has.
 */
const headerNotes = computed(() => {
  const result = new Map<string, TableHeaderNote[]>()
  for (const id of seriesIds.value) {
    const cells = tableCells.value.series.get(id)
    const range = getSeriesRange(cells, tableData.value, moreRows.value)
    const notes: TableHeaderNote[] = []
    // Only of a series that has an answer: one that is still on its way, or
    // whose request failed, has no values in the table either
    if (range.isEmpty && !isFirstLoad.value && answeredIds.value.has(id)) {
      notes.push({
        id: 'empty',
        text: t('timeSeriesTable.noValues'),
        full: t('timeSeriesTable.noValuesLoaded'),
      })
    }
    if (range.from !== undefined) {
      notes.push({
        id: 'from',
        word: t('timeSeriesTable.valuesFrom'),
        sign: '≥',
        text: formatNoteTime(range.from),
        full: t('timeSeriesTable.firstValue', {
          time: d(range.from, 'tableDateTime'),
        }),
      })
    }
    if (range.to !== undefined) {
      notes.push({
        id: 'to',
        word: t('timeSeriesTable.valuesTo'),
        sign: '≤',
        text: formatNoteTime(range.to),
        full: t('timeSeriesTable.lastValue', {
          time: d(range.to, 'tableDateTime'),
        }),
      })
    }
    if (cells?.allFlagged) {
      notes.push({
        id: 'flag',
        text: t(allFlaggedTexts[cells.allFlagged]),
        full: t('timeSeriesTable.allFlaggedHint'),
      })
    }
    if (notes.length) result.set(id, notes)
  }
  return result
})
const seriesUnits = computed(
  () =>
    new Map(
      (props.config?.series ?? []).map((series) => [
        series.id,
        getSeriesUnit(series, seriesLookup.value),
      ]),
    ),
)
// The first load of this table is going on: until it is over, a series
// whose unit is not known yet stays in the group of its name
const hasLoadedOnce = ref(false)
const hasStartedLoading = ref(props.isLoading)
const isFirstLoad = computed(
  () => hasStartedLoading.value && !hasLoadedOnce.value,
)
let hasLoadEnded = false
/**
 * The first load is over when loading has ended with the table in view.
 * Loading also stops when the user leaves the table, for the chart or
 * another tab, and goes on when they come back: that is still the first.
 */
function endFirstLoad() {
  if (hasLoadEnded && !props.isLoading && !isTableHidden && isTableDrawn()) {
    hasLoadedOnce.value = true
  }
}
watch(
  () => props.isLoading,
  (isLoading, wasLoading) => {
    if (isLoading) hasStartedLoading.value = true
    if (!wasLoading || isLoading) return
    hasLoadEnded = true
    // After the page is drawn: a table that was left is hidden by then
    requestAnimationFrame(endFirstLoad)
  },
  { flush: 'sync' },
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
  state: computed(() => ({
    sorting: sorting.value,
    rowSelection: rowSelection.value,
  })),
  onSortingChange: (updater) => {
    // While editing the order stays: the table locks its sort buttons. The
    // rows stay sorted, also when a row is inserted.
    if (isEditing.value) return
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
    updateTableHeaders()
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
      selectDateRow()
      openAtData()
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
    const previousSeriesIds = seriesIds.value
    seriesIds.value = getUniqueSeriesIds(props.config.series)
    // Another display or location is another table, which opens at its own
    // data. More series of the same table, such as ensemble members that
    // arrive later, leave the table where the user has it.
    if (isOtherTable(previousSeriesIds, seriesIds.value)) {
      hasUserMovedTable = false
      openedAt = undefined
      hasLoadedOnce.value = false
      hasStartedLoading.value = props.isLoading
      hasLoadEnded = false
    }
    updateTableHeaders()
  },
)

function updateTableHeaders() {
  tableHeaders.value = createTableHeaders(
    props.config?.series,
    seriesIds.value,
    props.settings.allowDateTimeSorting,
    seriesLookup.value,
    isFirstLoad.value,
  )
}

// The unit of a series, and the name of one without a legend text, are in
// its time series, which arrives after the table is made
watch(
  () => [
    isFirstLoad.value,
    ...(props.config?.series ?? []).map(
      (item) =>
        `${getSeriesName(item, seriesLookup.value)}\n${getSeriesUnit(item, seriesLookup.value)}`,
    ),
  ],
  (current, previous) => {
    if (current.join('\n') !== previous.join('\n')) updateTableHeaders()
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

  const previousTimes = rowTimes.value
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

  // The user has the table where they want it: rows that are added above
  // their view, by a refresh or by loading more, must not move it
  const element = tableScrollElement.value
  // Not while it is hidden: it has no position then, and gets one when shown
  if (hasUserMovedTable && element && !isTableHidden && isTableDrawn()) {
    const shift = getScrollShift({
      previousTimes,
      times: rowTimes.value,
      scrollTop: element.scrollTop,
      rowHeight: virtualItemHeight.value,
      descending: isDateDescending.value,
    })
    if (shift !== 0) {
      // From where it stood: with fewer rows the browser has moved the
      // table up already when the rows are drawn
      const scrollTop = element.scrollTop + shift
      await nextTick()
      scrollOwn(() => (element.scrollTop = scrollTop))
    }
  }

  await nextTick()
  selectDateRow()
  openAtData()
  endFirstLoad()

  isWaitingForTableUpdate.value = props.isLoading
}

onMounted(async () => {
  await nextTick()
  tableScrollElement.value = virtualTable.value?.scrollElement ?? null
  tableScrollElement.value?.addEventListener('scroll', handleTableScroll, {
    passive: true,
  })
  for (const type of userMoveEvents) {
    tableScrollElement.value?.addEventListener(type, markUserMovedTable, {
      passive: true,
    })
  }
  if (tableContainer.value) {
    selectedDateResizeObserver = new ResizeObserver(() => {
      const width = tableScrollElement.value?.clientWidth
      tableLineWidth.value = width ? `${width}px` : undefined
      updateTableShown()
      updateSelectedDateVisibility()
      endFirstLoad()
    })
    const resizeTargets = [
      tableContainer.value,
      tableScrollElement.value,
      tableScrollElement.value?.querySelector('thead'),
    ]
    for (const target of resizeTargets) {
      if (target) selectedDateResizeObserver.observe(target)
    }
  }
  selectDateRow()
  openAtData()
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
  for (const type of userMoveEvents) {
    tableScrollElement.value?.removeEventListener(type, markUserMovedTable)
  }
  selectedDateResizeObserver?.disconnect()
  longPress.stop()
  stopDragSelection()
  if (selectedDateVisibilityFrame !== undefined) {
    cancelAnimationFrame(selectedDateVisibilityFrame)
  }
  if (ownScrollFrame !== undefined) cancelAnimationFrame(ownScrollFrame)
})

/**
 * What the tooltip of a cell tells: the value, flag, source, comment and
 * user of its event, its place in a run of the same flag, and for a gap from
 * when to when a value is missing. Undefined for a cell with nothing to
 * tell, such as one outside the range of its series without an event.
 */
function getCellTooltip(row: TableData, seriesId: string) {
  const datum = row[seriesId]
  const item: Partial<TableSeriesData> =
    datum === undefined || datum instanceof Date ? {} : datum
  const series = tableCells.value.series.get(seriesId)
  const index = tableCells.value.rowOfTime.get(row.date.getTime())
  const kind =
    series && index !== undefined ? series.kinds[index] : CellKind.Blank
  const gap =
    series && index !== undefined && kind === CellKind.Gap
      ? findGap(series, index)
      : undefined
  if (!gap && !item.tooltip) return undefined
  const run =
    series && index !== undefined && kind === CellKind.Value
      ? series.runs[series.runOfRow[index]]
      : undefined
  return {
    // The number as FEWS sent it: the cell can show it with more zeros
    value: hasCellValue(item) ? String(item.y) : undefined,
    unit: seriesUnits.value.get(seriesId),
    noValue: gap ? t('timeSeriesTable.noValue') : undefined,
    gap: gap && gap.count > 1 ? getGapText(gap) : undefined,
    flag: item.flag,
    flagName: store.getFlagName(item.flag ?? ''),
    run: series && run && run.count > 1 ? getRunText(series, run, index!) : '',
    flagSource: store.getFlagSourceName(item.flagSource),
    flagColor: item.flagColor,
    user: item.user,
    comment: item.comment,
  }
}

function getGapText(gap: SeriesGap) {
  const range = t('timeSeriesTable.gapRange', {
    from: d(gap.from, 'tableDateTime'),
    to: d(gap.to, 'tableDateTime'),
  })
  return `${range}, ${t('timeSeriesTable.gapTimes', gap.count)}`
}

/** "3 of 12 in this run", counted as the table shows the run */
function getRunText(series: SeriesCells, run: FlagRun, index: number) {
  const fromStart = getRunPosition(series, run, index)
  return t('timeSeriesTable.runPosition', {
    position: isDateDescending.value ? run.count - fromStart + 1 : fromStart,
    count: run.count,
  })
}

function showTooltip(
  element: HTMLElement,
  row: TableData,
  seriesId: string,
  source: TooltipSource,
) {
  const content = getCellTooltip(row, seriesId)
  if (!content) return
  hideTooltip()
  activator.value = element
  tooltipSource = source
  tooltip.value = true
  tooltipItem.value = content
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
function onPointerenter(event: PointerEvent, row: TableData, id: string) {
  if (event.pointerType === 'touch') return
  showTooltip(event.currentTarget as HTMLElement, row, id, 'mouse')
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
  const index = tableCells.value.rowOfTime.get(time)
  const row = index === undefined ? undefined : tableData.value[index]
  if (!row || !getCellTooltip(row, seriesId)) return
  if (isEditing.value && canEditItem(row, seriesId)) return
  return { element, row, seriesId }
}

let pressedCell: ReturnType<typeof getTooltipCell>
const longPress = createLongPress({
  open: () => {
    if (pressedCell) {
      showTooltip(
        pressedCell.element,
        pressedCell.row,
        pressedCell.seriesId,
        'touch',
      )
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
    showTooltip(cell.element, cell.row, cell.seriesId, 'keyboard')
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
    changedSeriesIds.value.has(seriesId) &&
    !invalidCounts.value.has(seriesId)
  )
}

/**
 * What is saved of a series: the cells with a change, as they are counted
 * near Save. A cell that was touched and has what it had, or a new row that
 * was left empty, is not sent.
 */
function getModifiedTimeSeriesData(seriesId: string) {
  const originalRows = new Map(
    tableData.value.map((row) => [row.date.getTime(), row]),
  )
  const newModifiedData = newTableData.value.filter((item) =>
    hasEditedSeriesChanges(
      item,
      originalRows.get(item.date.getTime()),
      seriesId,
    ),
  )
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
      message: t('timeSeriesTable.saveFailed'),
    })
    return false
  } finally {
    const nextSaving = new Set(savingSeriesIds.value)
    lockedSeriesIds.forEach((id) => nextSaving.delete(id))
    savingSeriesIds.value = nextSaving
  }
}

const qualityOfFlagEdit: Partial<
  Record<
    NonNullable<TableSeriesData['flagEdit']>,
    TableSeriesData['flagQuality']
  >
> = {
  Reliable: 'RELIABLE',
  Doubtful: 'DOUBTFUL',
  Unreliable: 'UNRELIABLE',
  'Persistent Unreliable': 'UNRELIABLE',
}

/** What a cell has after its change is saved */
function getSavedCell(
  edited: Partial<TableSeriesData>,
  original: Partial<TableSeriesData> | undefined,
): Partial<TableSeriesData> {
  const saved = { ...original, ...edited }
  // A field holds a number, or the text that was typed
  const value: unknown = edited.y
  saved.y = isEmptyValue(value) ? null : Number(value)
  const quality =
    edited.flagEdit && edited.flagEdit !== original?.flagEdit
      ? qualityOfFlagEdit[edited.flagEdit]
      : undefined
  if (quality) saved.flagQuality = quality
  return saved
}

/** A cell as it is sent to be saved, at the time it has then */
interface SentCell {
  time: number
  seriesId: string
  data: Partial<TableSeriesData>
}

/** The cells with a change of the series, as they are when they are sent */
function getSentCells(seriesIds: readonly string[]) {
  const { rowOfTime } = tableCells.value
  const cells: SentCell[] = []
  for (const edited of newTableData.value) {
    const time = edited.date.getTime()
    const row = tableData.value[rowOfTime.get(time) ?? -1]
    for (const seriesId of seriesIds) {
      const data = edited[seriesId]
      if (!data || data instanceof Date) continue
      if (!hasEditedSeriesChanges(edited, row, seriesId)) continue
      cells.push({ time, seriesId, data: { ...data } })
    }
  }
  return cells
}

/**
 * The rows get what was saved: the cells that were sent, at the times they
 * were sent with. The web service gives it only with the next refresh; until
 * then a series that is no longer edited would show its old values, and
 * typing one of them back would count as no change.
 */
function applySavedChanges(sent: readonly SentCell[]) {
  if (sent.length === 0) return
  const rows = toRaw(tableData.value)
  const rowByTime = new Map(rows.map((row) => [row.date.getTime(), row]))
  const newRows = new Set<TableData>()
  const savedIds = new Map<TableData, Set<string>>()
  for (const { time, seriesId, data } of sent) {
    const row = rowByTime.get(time)
    if (!row) continue
    const original = row[seriesId]
    row[seriesId] = getSavedCell(
      data,
      original instanceof Date ? undefined : original,
    )
    if (row.isNewRow) newRows.add(row)
    const ids = savedIds.get(row) ?? new Set<string>()
    savedIds.set(row, ids.add(seriesId))
  }
  for (const row of newRows) {
    endNewRow(row, savedIds.get(row) ?? new Set())
  }
  tableData.value = [...rows]
}

/**
 * A new row with a saved value is a row as any other, also for a series
 * that is still edited: it stays when that edit is cancelled, its time is
 * fixed, and a change in it is a change of what was saved. The empty cells
 * it had for the other series were never sent: they are no events.
 */
function endNewRow(row: TableData, savedSeriesIds: ReadonlySet<string>) {
  delete row.isNewRow
  for (const key of Object.keys(row)) {
    if (key !== 'date' && !savedSeriesIds.has(key)) delete row[key]
  }
  const time = row.date.getTime()
  const staged = newTableData.value.find((item) => item.date.getTime() === time)
  if (staged) delete staged.isNewRow
}

async function save(seriesId: string) {
  if (!canSaveTimeSeries(seriesId)) return
  const changes = getModifiedTimeSeriesData(seriesId)
  const sent = getSentCells([seriesId])
  if (!(await persistChanges(changes, [seriesId]))) return
  applySavedChanges(sent)
  stopEditTimeSeries(seriesId)
  emit('change', changes)
}

async function saveAllChanges() {
  if (!changedSeriesIds.value.size || savingSeriesIds.value.size) return
  if (invalidTotal.value > 0) return
  const changes: ReturnType<typeof tableDataToTimeSeries> = {}
  for (const id of changedSeriesIds.value) {
    Object.assign(changes, getModifiedTimeSeriesData(id))
  }
  // Unchanged series are locked too, as their edit state is closed afterwards
  const sent = getSentCells([...changedSeriesIds.value])
  if (!(await persistChanges(changes, [...editedSeriesIds.value]))) return
  applySavedChanges(sent)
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
    const newRow = getNewRow(systemTimeAuthority.now())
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
    return t('timeSeriesTable.selectOneRow')
  }
  if (selectedRowDates.value.size === 0 && tableData.value.length > 0) {
    return t('timeSeriesTable.selectRowFirst')
  }
  return ''
})
const rowAdditionDisabled = computed(() => !!rowAdditionDisabledReason.value)
// The row that a new one is inserted next to: the one the user sees selected,
// whatever the selected time is
const highlightedRow = computed(() => {
  const [date] = selectedRowDates.value
  return tableData.value.find((row) => row.date.getTime() === date)
})

function isSeriesCellSelected(item: TableData, columnId: string) {
  return (
    isEditing.value &&
    selectionSeriesId.value === columnId &&
    selectedRowDates.value.has(item.date.getTime())
  )
}

// The key of the text, which then follows the language
const dateError = ref('')

/**
 * A change of the row is on its way to be saved, with the time the row has
 * now: until the save ends, that time stays
 */
function isRowBeingSaved(row: TableData) {
  if (savingSeriesIds.value.size === 0) return false
  const time = row.date.getTime()
  const staged = newTableData.value.find((item) => item.date.getTime() === time)
  if (!staged) return false
  return [...savingSeriesIds.value].some((seriesId) =>
    hasEditedSeriesChanges(staged, row, seriesId),
  )
}

function updateNewRowDate(item: TableData, date: Date) {
  if (isRowBeingSaved(item)) return
  dateError.value = ''
  const previous = item.date.getTime()
  const next = date.getTime()
  if (previous === next) return
  if (!Number.isFinite(next)) {
    dateError.value = 'timeSeriesTable.invalidDate'
  } else if (tableData.value.some((row) => row.date.getTime() === next)) {
    dateError.value = 'timeSeriesTable.dateExists'
  }
  if (dateError.value) return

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
  // The rows stay in the order of their dates: the cells, the steps to what
  // is to check and the place of a row that is inserted next all count on it
  tableData.value = [...toRaw(tableData.value)].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  )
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
    !(event.target instanceof HTMLSelectElement)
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
    // The modified row can be there for another series only. The other fields of
    // this cell are then still those of the table: left out, they are erased.
    const modifiedRowData =
      modifiedIndex === undefined
        ? undefined
        : newTableData.value[modifiedIndex][seriesId]
    const existingData = modifiedRowData ?? row[seriesId]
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

  // Not marked when no row has this time. While editing the marks are those of
  // the user, see selectedRowDates
  selected.value = selectedRow.hasSelectedTime ? selectedRow.item : undefined
  if (scrollIntoView) {
    isSelectedDateVisible.value = true
    nextTick(() => {
      scrollOwn(() =>
        virtualTable.value?.scrollToIndex(selectedRow.displayIndex, 'center'),
      )
      updateSelectedDateVisibility()
    })
  }
}

function scrollToLoadedBoundary(boundary: 'first' | 'last') {
  if (tableData.value.length === 0) return

  const dateIndex = boundary === 'first' ? 0 : tableData.value.length - 1
  hasUserMovedTable = true

  virtualTable.value?.scrollToIndex(getDisplayIndex(dateIndex), 'start')
  updateSelectedDateVisibility()
}

/**
 * The row at which the selected time is in the table: the nearest one. It is
 * only marked when it has that time, not in a gap or far outside the rows.
 */
function getSelectedDateRow() {
  const time = props.selectedDate?.getTime()
  if (time === undefined) return

  const dateIndex = findNearestRowIndex(rowTimes.value, time)
  const item = tableData.value[dateIndex]
  if (item === undefined) return

  return {
    item,
    displayIndex: getDisplayIndex(dateIndex),
    hasSelectedTime: findRowIndexAt(rowTimes.value, time) >= 0,
  }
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

function handleTableScroll() {
  hideTooltip('touch')
  // Not drawn, or not put back yet after it was: the browser has set the
  // position to 0. That is not the user, and no reason to load more rows.
  if (!isTableDrawn()) isTableHidden = true
  if (isTableHidden) return
  updateSelectedDateVisibility()
  const scrollTop = tableScrollElement.value?.scrollTop ?? 0
  const scrollLeft = tableScrollElement.value?.scrollLeft ?? 0
  viewScrollTop.value = scrollTop
  const hasMoved = scrollTop !== lastScrollTop || scrollLeft !== lastScrollLeft
  lastScrollTop = scrollTop
  lastScrollLeft = scrollLeft
  seenPosition = {
    scrollTop,
    scrollLeft,
    times: rowTimes.value,
    rowHeight: virtualItemHeight.value,
  }
  if (positionRowHeight <= 0) positionRowHeight = virtualItemHeight.value
  // Its own scroll must not load more rows: that would move the table again.
  // It always moves the table; an event without movement is not its own.
  if (isOwnScroll && hasMoved) return
  // Any other scroll is the user's, whatever made it: the wheel, the scroll
  // bar, the keyboard or a tool
  hasUserMovedTable = true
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

  emit('load-more-data', direction)
}
</script>

<style scoped>
/*
 * The row of the groups is low and belongs to the headers under it. A group
 * whose name takes two lines makes it higher.
 */
.table-view :deep(thead tr:first-child:not(:last-child) th) {
  height: 1.5rem;
  padding-block: 2px;
  border-bottom-width: 0;
  white-space: normal;
  vertical-align: top;
}

/*
 * The names of the columns are at the bottom, so those with one line and with
 * more, and the colours of the series under them, end at the same height. The
 * buttons beside a name stay in the middle: at the bottom, their tooltips
 * would cover the first row of values. The checkbox for all rows does too.
 */
.table-view :deep(thead tr:last-child th[data-column-id]) {
  padding-block: 0;
  vertical-align: bottom;
}

.table-view :deep(thead tr:last-child .ui-table__header-content) {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.table-view :deep(thead tr:last-child .ui-table__header-main) {
  flex: 1 0 auto;
  align-items: flex-end;
}

.table-view :deep(thead tr:last-child .ui-table__sort-button) {
  align-items: flex-end;
}

.table-view :deep(thead tr:last-child .ui-table__actions) {
  align-self: center;
  margin-block: 4px;
}

/*
 * A series that is edited has the names of its fields under its own name. The
 * other columns keep that line free, also when that makes the header higher:
 * all names stay at one height, and where they were before editing.
 */
.table-view :deep(thead tr:last-child .ui-table__header-details) {
  margin-block: 0 4px;
}

.table-view
  :deep(
    thead
      tr:last-child:has(.ui-table__header-details)
      .ui-table__header-content:not(:has(.ui-table__header-details))::after
  ) {
  flex: 0 0 calc(1lh + 4px);
  font-size: 0.75rem;
  content: '';
}

/*
 * The checkbox for all rows is in the row of the groups. It reaches into the
 * empty cell under it: the row stays as low, and the names under it stay in
 * place, when editing starts.
 */
.table-view :deep(thead tr:first-child:not(:last-child) .ui-table__selection) {
  z-index: 32;
}

.table-view
  :deep(thead tr:first-child:not(:last-child) .ui-table__check-target) {
  position: absolute;
  inset: 0 0 auto;
}

/* The room after the last column is part of that row too */
.table-view :deep(thead tr:first-child:not(:last-child)::after) {
  border-bottom-width: 0;
}

/* A line where a group of columns starts, and after it */
.table-view
  :deep(thead tr:first-child:not(:last-child) th[colspan]:not([colspan='1'])),
.table-view
  :deep(
    thead
      tr:first-child:not(:last-child)
      th[colspan]:not([colspan='1'])
      + th[colspan='1']
  ),
.table-view :deep(th:has(.table-column-header--starts-group)),
.table-view :deep(td:has(.table-cell--starts-group)) {
  border-left: var(--ui-border-width) solid var(--ui-border);
}

/* The box the marks of a cell are placed in: its line, shape and corner */
.table-view :deep(td.ui-table__cell:not(.ui-table__sticky-cell)) {
  position: relative;
}

/* Stays in view while the table scrolls sideways */
.table-edge-note {
  position: sticky;
  left: 0;
  display: inline-block;
  box-sizing: border-box;
  width: var(--table-line-width, 100%);
  padding-inline: var(--ui-control-px);
  color: var(--ui-muted);
  font-size: calc(var(--ui-font-size) - 1px);
  text-align: center;
}

.table-unsaved-count {
  color: var(--ui-on-surface);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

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

/* Inline, so copying a row has the date next to its values as before */
.table-date-cell {
  white-space: nowrap;
}

/*
 * The status line stays on one row. What does not fit is shortened, by the
 * width of the table and not of the window: first "loaded" and the year of
 * the dates, then the dates, then the number of rows.
 */
.table-status-bar {
  container-type: inline-size;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  white-space: nowrap;
}

/* The key hints of edit mode are longer than a narrow table */
.table-status-bar--editing {
  flex-wrap: wrap;
  white-space: normal;
}

.table-status-bar__summary {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 4px 12px;
  min-width: 0;
}

.table-status-bar__summary > * {
  flex: 0 0 auto;
}

.table-status-bar__summary > .table-to-check {
  /* What the stop is gives way: it is cut off before anything else */
  flex: 0 1 auto;
}

.table-status-bar__medium {
  display: none;
}

.table-status-bar__date-range,
.table-status-bar__jumps {
  /* Fieldsets: without the frame and the room a browser gives them */
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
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
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
}

.table-status-bar__date-chip-action[aria-disabled='true'] {
  cursor: not-allowed;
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

.table-status-bar__activity {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 4px;
}

.table-status-bar__activity-icon {
  display: none;
}

.table-status-bar__keyboard-hint,
.table-status-bar__keyboard-hint > span {
  display: inline-flex;
  align-items: center;
}

.table-status-bar__keyboard-hint {
  flex-wrap: wrap;
  gap: 0 10px;
}

.table-status-bar__keyboard-hint > span {
  line-height: 20px;
}

.table-status-bar__keyboard-hint kbd {
  margin-right: 3px;
  vertical-align: 0.15em;
}

@container (max-width: 760px) {
  .table-status-bar__wide {
    display: none;
  }

  .table-status-bar__medium {
    display: inline;
  }

  .table-status-bar__summary {
    gap: 4px 8px;
  }

  /* The text stays for screen readers, an icon shows it */
  .table-status-bar__activity-icon {
    display: inline-flex;
  }

  .table-status-bar__activity-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@container (max-width: 520px) {
  .table-status-bar__date {
    display: none;
  }

  .table-status-bar__date-divider {
    margin-inline: 6px;
  }
}

@container (max-width: 340px) {
  .table-status-bar__count {
    display: none;
  }
}
</style>
