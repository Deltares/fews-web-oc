<template>
  <div
    class="ui-table-panel"
    :class="{ 'ui-table-panel--marks': $slots.marks }"
  >
    <div v-if="$slots.toolbar" class="ui-table-panel__toolbar">
      <slot name="toolbar" />
    </div>
    <div
      :ref="virtualizer.bindScroller"
      class="ui-table__viewport tw:w-full tw:overflow-auto"
      :class="{
        'ui-table__viewport--virtualized': virtualized && height === undefined,
        'ui-table__viewport--marks': marksRoom,
      }"
      :style="viewportStyle"
    >
      <table
        class="ui-table tw:w-full tw:text-left"
        :class="{
          'ui-table--selectable': selectable,
          'ui-table--fit': fitColumns,
        }"
        :aria-label="ariaLabel ?? t('ui.table.label')"
        :aria-busy="loading"
        @keydown="onTableKeydown"
      >
        <!--
          With headers over several columns: the groups of columns, which a
          header with the scope `colgroup` is the header of
        -->
        <template v-if="table.getHeaderGroups().length > 1">
          <colgroup v-if="selectable" />
          <colgroup
            v-for="header in table.getHeaderGroups()[0].headers"
            :key="header.id"
            :span="header.colSpan"
          />
        </template>
        <thead
          ref="tableHeader"
          class="tw:sticky tw:top-0 tw:z-20 tw:bg-surface"
        >
          <tr
            v-for="headerGroup in table.getHeaderGroups()"
            :key="headerGroup.id"
          >
            <th
              v-if="selectable"
              class="ui-table__selection ui-table__header"
              scope="col"
            >
              <label
                v-if="headerGroup.depth === 0"
                class="ui-table__check-target"
              >
                <input
                  type="checkbox"
                  class="ui-table__checkbox"
                  :aria-label="t('ui.table.selectAllRows')"
                  :checked="tableSelection.getIsAllRowsSelected?.()"
                  :indeterminate="
                    !tableSelection.getIsAllRowsSelected?.() &&
                    tableSelection.getIsSomeRowsSelected?.()
                  "
                  :disabled="!rows.some((row) => canSelect(row))"
                  @click="onSelectAll($event)"
                />
              </label>
            </th>
            <th
              v-for="header in headerGroup.headers"
              :key="header.id"
              :data-column-id="header.column.id"
              :colspan="header.colSpan"
              :scope="header.colSpan > 1 ? 'colgroup' : 'col'"
              :aria-sort="
                sortableColumn(header.column).getIsSorted?.() === 'asc'
                  ? 'ascending'
                  : sortableColumn(header.column).getIsSorted?.() === 'desc'
                    ? 'descending'
                    : undefined
              "
              :class="{
                'ui-table__sticky-cell':
                  stickyFirstColumn && firstColumnId === header.column.id,
                'ui-table__header--numeric': isNumeric(header.column.id),
              }"
              class="ui-table__header tw:border-b tw:border-border tw:px-3 tw:text-on-surface tw:font-medium"
            >
              <div
                v-if="!header.isPlaceholder"
                class="ui-table__header-content"
              >
                <div class="ui-table__header-main">
                  <slot :name="`header-${header.column.id}`" :header="header">
                    <button
                      v-if="hasSorting(header.column)"
                      type="button"
                      :disabled="
                        sortLocked ||
                        !sortableColumn(header.column).getCanSort?.()
                      "
                      class="ui-table__sort-button tw:inline-flex tw:items-center tw:gap-2 tw:text-inherit"
                      @click="
                        sortableColumn(
                          header.column,
                        ).getToggleSortingHandler?.()?.($event)
                      "
                    >
                      <FlexRender :header="header" />
                      <i
                        class="mdi"
                        :class="
                          sortableColumn(header.column).getIsSorted?.() ===
                          'asc'
                            ? 'mdi-arrow-up'
                            : sortableColumn(header.column).getIsSorted?.() ===
                                'desc'
                              ? 'mdi-arrow-down'
                              : 'mdi-unfold-more-horizontal'
                        "
                        aria-hidden="true"
                      />
                    </button>
                    <FlexRender v-else :header="header" />
                  </slot>
                  <div
                    v-if="$slots[`header-actions-${header.column.id}`]"
                    class="ui-table__actions"
                  >
                    <slot
                      :name="`header-actions-${header.column.id}`"
                      :header="header"
                    />
                  </div>
                </div>
                <div
                  v-if="$slots[`header-details-${header.column.id}`]"
                  class="ui-table__header-details"
                >
                  <slot
                    :name="`header-details-${header.column.id}`"
                    :header="header"
                  />
                </div>
                <span
                  v-if="columnMeta(header.column).accent"
                  class="ui-table__column-accent"
                  :style="{ background: columnMeta(header.column).accent }"
                  aria-hidden="true"
                />
              </div>
            </th>
          </tr>
        </thead>
        <tbody ref="tableBody">
          <tr v-if="rows.length === 0">
            <td
              :colspan="spanCount"
              class="tw:px-3 tw:py-4 tw:text-center tw:text-muted"
            >
              <slot name="empty">{{ t('ui.table.empty') }}</slot>
            </td>
          </tr>
          <template v-else>
            <!--
              A note above or below the rows, such as that more rows can be
              loaded there. Not a row of the data: no index, not selectable.
            -->
            <tr v-if="$slots['before-rows']" class="ui-table__note">
              <td :colspan="spanCount"><slot name="before-rows" /></td>
            </tr>
            <template v-for="{ row, index, gap } in renderedRows" :key="row.id">
              <tr v-if="gap > 0" inert>
                <td
                  :colspan="spanCount"
                  class="ui-table__spacer"
                  :style="{ height: `${gap}px` }"
                />
              </tr>
              <tr
                :ref="measureRow"
                :data-index="index"
                :data-row-id="row.id"
                :style="{ scrollMarginTop: `${headerHeight}px` }"
                class="ui-table__row"
                :class="{
                  'ui-table__row--selected': selection(row).getIsSelected?.(),
                  'ui-table__row--selectable': canSelect(row),
                }"
                :aria-selected="isRowSelected(row)"
                tabindex="-1"
                @mousedown="emit('rowMousedown', row.original, $event)"
                @click="onRowClick(row, $event)"
                @focusin="onRowFocus(row, $event)"
              >
                <td
                  v-if="selectable"
                  class="ui-table__selection ui-table__cell"
                  data-column-index="0"
                  :tabindex="!canSelect(row) && isActiveCell(row, 0) ? 0 : -1"
                >
                  <input
                    type="checkbox"
                    class="ui-table__checkbox"
                    :aria-label="t('ui.table.selectRow', { row: index + 1 })"
                    :checked="selection(row).getIsSelected?.()"
                    :disabled="!canSelect(row)"
                    :tabindex="isActiveCell(row, 0) ? 0 : -1"
                    @click.stop="onCheckboxClick(row, $event)"
                  />
                </td>
                <td
                  v-for="(cell, cellIndex) in visibleCells(row)"
                  :key="cell.id"
                  :data-column-index="cellIndex + (selectable ? 1 : 0)"
                  :data-column-id="cell.column.id"
                  :tabindex="
                    isActiveCell(row, cellIndex + (selectable ? 1 : 0)) ? 0 : -1
                  "
                  :class="{
                    'ui-table__sticky-cell':
                      stickyFirstColumn && firstColumnId === cell.column.id,
                    'ui-table__cell--numeric': isNumeric(cell.column.id),
                    'ui-table__cell--selected': cellSelected?.(
                      row.original,
                      cell.column.id,
                    ),
                  }"
                  class="ui-table__cell tw:px-3 tw:text-on-surface"
                >
                  <slot
                    :name="`cell-${cell.column.id}`"
                    :cell="cell"
                    :row="row.original"
                    :table-row="row"
                    :value="cell.getValue()"
                  >
                    <FlexRender :cell="cell" />
                  </slot>
                </td>
              </tr>
            </template>
            <tr v-if="bottomPadding > 0" inert>
              <td
                :colspan="spanCount"
                class="ui-table__spacer"
                :style="{ height: `${bottomPadding}px` }"
              />
            </tr>
            <tr v-if="$slots['after-rows']" class="ui-table__note">
              <td :colspan="spanCount"><slot name="after-rows" /></td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <!--
      For UiScrollMarks: a margin left of the table, which does not scroll
      with it, and the marks over it, next to the rows
    -->
    <template v-if="$slots.marks">
      <div
        v-if="marksRoom"
        class="ui-table__gutter"
        :style="gutterStyle"
        aria-hidden="true"
      >
        <div
          class="ui-table__gutter-header"
          :style="{ height: `${headerHeight}px` }"
        />
      </div>
      <div class="ui-table__marks" :style="marksStyle">
        <slot name="marks" :header-height="headerHeight" :list="marksList" />
      </div>
    </template>
    <div v-if="selectable || $slots.footer" class="ui-table-panel__footer">
      <slot name="footer">
        <span aria-live="polite">
          <strong v-if="selectedCount">{{
            t('ui.table.selected', { count: selectedCount })
          }}</strong>
          <template v-else>{{
            t('ui.table.rows', { count: rows.length })
          }}</template>
        </span>
        <span class="ui-table-panel__hint">
          {{
            selectedCount ? t('ui.table.rangeHint') : t('ui.table.selectHint')
          }}
        </span>
        <button
          v-if="selectedCount"
          type="button"
          class="ui-table-panel__clear"
          @click="clearSelection(true)"
        >
          {{ t('common.clearSelection') }}
        </button>
      </slot>
    </div>
  </div>
</template>

<script
  setup
  lang="ts"
  generic="TFeatures extends TableFeatures, TData extends RowData"
>
import {
  computed,
  nextTick,
  ref,
  shallowRef,
  useSlots,
  watch,
  watchEffect,
  watchPostEffect,
  type ComponentPublicInstance,
} from 'vue'
import { useElementBounding, useResizeObserver } from '@vueuse/core'
import type {
  Column,
  ColumnMeta,
  Column_RowSorting,
  Row,
  Row_ColumnVisibility,
  Row_RowSelection,
  RowSelectionState,
  RowData,
  Table,
  Table_ColumnVisibility,
  Table_RowSelection,
  TableFeatures,
} from '@tanstack/vue-table'
import { FlexRender } from '@tanstack/vue-table'
import { useUiI18n } from '../config'
import type { UiScrollMarksList } from '../scroll-marks'
import { useVirtualizer } from '../virtual/useVirtualizer'
import type { UiTableColumnMeta } from './types'

const props = withDefaults(
  defineProps<{
    table: Table<TFeatures, TData>
    virtualized?: boolean
    rowHeight?: number
    height?: string | number
    stickyFirstColumn?: boolean
    selectable?: boolean
    ariaLabel?: string
    loading?: boolean
    cellSelected?: (row: TData, columnId: string) => boolean
    /**
     * Columns as wide as their content needs, with the room that is left at
     * the right of the last column. Without it the columns share that room.
     */
    fitColumns?: boolean
    /**
     * The rows keep the order they have and the user can't change it, as
     * while rows are edited. Not by turning sorting off in the table: the
     * rows are then no longer sorted when they change.
     */
    sortLocked?: boolean
    /**
     * A margin of 24px left of the table for the marks of the slot `marks`,
     * while there are marks
     */
    marksRoom?: boolean
  }>(),
  {
    virtualized: false,
    stickyFirstColumn: false,
    selectable: false,
    ariaLabel: undefined,
    fitColumns: false,
    sortLocked: false,
    marksRoom: false,
  },
)

const emit = defineEmits<{
  rowClick: [row: TData, event: MouseEvent]
  rowMousedown: [row: TData, event: MouseEvent]
  rowKeydown: [row: TData, event: KeyboardEvent]
}>()

watchEffect(() => {
  if (props.selectable && !props.table.options.features.rowSelectionFeature) {
    throw new Error('UiTable selectable requires TanStack rowSelectionFeature')
  }
})

const { t } = useUiI18n()

const tableHeader = ref<HTMLTableSectionElement | null>(null)
const tableBody = ref<HTMLTableSectionElement | null>(null)
const measuredRowHeight = ref(32)
const rowHeight = computed(() => props.rowHeight ?? measuredRowHeight.value)
const { height: headerHeight } = useElementBounding(tableHeader, {
  updateTiming: 'next-frame',
  windowScroll: false,
  windowResize: false,
})
const rows = computed(() => props.table.getRowModel().rows)
const columns = computed(() => {
  const table: Table<TFeatures, TData> &
    Partial<Table_ColumnVisibility<TFeatures, TData>> = props.table
  return table.getVisibleLeafColumns?.() ?? table.getAllLeafColumns()
})
const firstColumnId = computed(() => columns.value[0]?.id)
const columnCount = computed(
  () => columns.value.length + (props.selectable ? 1 : 0),
)
// What a cell over the full width spans: the columns and, with
// `fitColumns`, the drawn cell for the room that is left
const spanCount = computed(() => columnCount.value + (props.fitColumns ? 1 : 0))
const tableSelection = computed(() => {
  const table: Table<TFeatures, TData> &
    Partial<Table_RowSelection<TFeatures, TData>> = props.table
  return table
})
const selectedCount = computed(
  () => tableSelection.value.getSelectedRowIds?.().length ?? 0,
)
interface CellPosition {
  rowId: string
  columnIndex: number
}
const activeCell = ref<CellPosition>()
const pendingFocus = ref<CellPosition & { control: boolean }>()
let selectionAnchor: string | undefined
let rangeBase: RowSelectionState | undefined

watchPostEffect(() => {
  const target = pendingFocus.value
  if (!target) return
  const renderedRow = renderedRows.value.find(
    ({ row }) => row.id === target.rowId,
  )
  if (!renderedRow) return
  const cell = scrollElement.value
    ?.querySelector<HTMLTableRowElement>(
      `tr[data-index="${renderedRow.index}"]`,
    )
    ?.cells.item(target.columnIndex)
  if (!cell) return
  const control = target.control
    ? cell.querySelector<HTMLElement>(
        'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href], [contenteditable="true"]',
      )
    : null
  ;(control ?? cell).focus({ preventScroll: true })
  revealCell(cell)
  pendingFocus.value = undefined
})

function isNumeric(columnId: string) {
  const column = columns.value.find((column) => column.id === columnId)
  return (
    (column && columnMeta(column).numeric) ??
    typeof rows.value[0]?.getValue(columnId) === 'number'
  )
}
function columnMeta(column: Column<TFeatures, TData>): UiTableColumnMeta {
  const meta = column.columnDef.meta as ColumnMeta<TFeatures, TData> | undefined
  return meta?.ui ?? {}
}

function isRowSelected(row: Row<TFeatures, TData>) {
  return (
    selection(row).getIsSelected?.() ||
    visibleCells(row).some((cell) =>
      props.cellSelected?.(row.original, cell.column.id),
    ) ||
    false
  )
}
const virtualizer = useVirtualizer({
  count: () => (props.virtualized ? rows.value.length : 0),
  estimate: () => rowHeight.value,
  key: (index) => rows.value[index]?.id ?? String(index),
  deps: rows,
  overscan: 8,
})
const { scroller: scrollElement, rows: virtualRows } = virtualizer
const renderedRows = computed(() => {
  if (!props.virtualized)
    return rows.value.map((row, index) => ({ row, index, gap: 0 }))
  // A focused row can stay mounted outside the visible range. Preserve the gap between ranges.
  let end = 0
  return virtualRows.value.map(({ start, size, index }) => {
    const gap = start - end
    end = start + size
    return { row: rows.value[index], index, gap }
  })
})
const tabStop = computed(() => {
  const active = activeCell.value
  const target =
    renderedRows.value.find(({ row }) => row.id === active?.rowId) ??
    renderedRows.value[0]
  return target
    ? {
        rowId: target.row.id,
        columnIndex: Math.min(active?.columnIndex ?? 0, columnCount.value - 1),
      }
    : undefined
})
const bottomPadding = computed(() => {
  if (!props.virtualized) return 0
  const lastRow = virtualRows.value.at(-1)
  return lastRow ? virtualizer.size.value - lastRow.start - lastRow.size : 0
})
// The slot `marks` lies over the rows: from below the header to the end of
// the viewport, without its scrollbars
const viewportBox = ref({ top: 0, height: 0, outerHeight: 0 })
useResizeObserver(scrollElement, () => {
  const viewport = scrollElement.value
  viewportBox.value = {
    top: viewport?.offsetTop ?? 0,
    height: viewport?.clientHeight ?? 0,
    outerHeight: viewport?.offsetHeight ?? 0,
  }
})
const gutterStyle = computed(() => ({
  top: `${viewportBox.value.top}px`,
  height: `${viewportBox.value.outerHeight}px`,
}))
const marksStyle = computed(() => ({
  top: `${viewportBox.value.top + headerHeight.value}px`,
  height: `${Math.max(viewportBox.value.height - headerHeight.value, 0)}px`,
}))

const viewportStyle = computed(() => ({
  height: typeof props.height === 'number' ? `${props.height}px` : props.height,
  '--ui-table-row-height': props.rowHeight ? `${props.rowHeight}px` : undefined,
}))

function sortableColumn(column: Column<TFeatures, TData>) {
  const result: Column<TFeatures, TData> &
    Partial<Column_RowSorting<TFeatures, TData>> = column
  return result
}

function hasSorting(column: Column<TFeatures, TData>) {
  const definition: typeof column.columnDef & { enableSorting?: boolean } =
    column.columnDef
  return (
    Boolean(column.accessorFn && sortableColumn(column).getCanSort) &&
    definition.enableSorting !== false
  )
}

function selection(row: Row<TFeatures, TData>) {
  const result: Row<TFeatures, TData> & Partial<Row_RowSelection> = row
  return result
}

function visibleCells(row: Row<TFeatures, TData>) {
  const visibility: Row<TFeatures, TData> &
    Partial<Row_ColumnVisibility<TFeatures, TData>> = row
  return visibility.getVisibleCells?.() ?? row.getAllCells()
}

function canSelect(row: Row<TFeatures, TData>) {
  return props.selectable && selection(row).getCanSelect?.()
}

function selectionState() {
  const state: RowSelectionState = {}
  for (const id of tableSelection.value.getSelectedRowIds?.() ?? [])
    state[id] = true
  return state
}

function selectRange(
  row: Row<TFeatures, TData>,
  checked: boolean,
  additive: boolean,
) {
  const anchorIndex = rows.value.findIndex(
    (item) => item.id === selectionAnchor,
  )
  const targetIndex = rows.value.findIndex((item) => item.id === row.id)
  if (anchorIndex < 0 || targetIndex < 0) return
  rangeBase ??= additive ? selectionState() : {}
  const next = { ...rangeBase }
  for (const item of rows.value.slice(
    Math.min(anchorIndex, targetIndex),
    Math.max(anchorIndex, targetIndex) + 1,
  )) {
    if (!canSelect(item)) continue
    if (checked) next[item.id] = true
    else delete next[item.id]
  }
  tableSelection.value.setRowSelection?.(next)
}

function updateSelection(
  row: Row<TFeatures, TData>,
  event: MouseEvent | KeyboardEvent,
  checked: boolean,
  additive: boolean,
) {
  if (!canSelect(row)) return
  if (
    event.shiftKey &&
    selectionAnchor &&
    selection(row).getCanMultiSelect?.()
  ) {
    selectRange(row, checked, additive)
    return
  }
  rangeBase = undefined
  if (additive) {
    selection(row).toggleSelected?.(checked)
  } else {
    tableSelection.value.setRowSelection?.(checked ? { [row.id]: true } : {})
  }
  selectionAnchor = row.id
}

function onCheckboxClick(row: Row<TFeatures, TData>, event: MouseEvent) {
  if (!(event.target instanceof HTMLInputElement)) return
  updateSelection(row, event, event.target.checked, true)
}

function onSelectAll(event: MouseEvent) {
  if (!(event.target instanceof HTMLInputElement)) return
  rangeBase = undefined
  selectionAnchor = activeCell.value?.rowId
  tableSelection.value.toggleAllRowsSelected?.(event.target.checked)
}

function clearSelection(restoreFocus = false) {
  tableSelection.value.resetRowSelection?.(true)
  selectionAnchor = undefined
  rangeBase = undefined
  if (restoreFocus && rows.value.length) {
    const index = Math.max(
      0,
      rows.value.findIndex((row) => row.id === activeCell.value?.rowId),
    )
    focusCell(index, activeCell.value?.columnIndex ?? 0)
  }
}

function isActiveCell(row: Row<TFeatures, TData>, columnIndex: number) {
  return (
    tabStop.value?.rowId === row.id && tabStop.value.columnIndex === columnIndex
  )
}

function onRowFocus(row: Row<TFeatures, TData>, event: FocusEvent) {
  if (!(event.target instanceof HTMLElement)) return
  const cell = event.target.closest<HTMLTableCellElement>('td')
  activeCell.value = { rowId: row.id, columnIndex: cell?.cellIndex ?? 0 }
  if (cell) revealCell(cell)
}

function revealCell(cell: HTMLTableCellElement) {
  const viewport = scrollElement.value
  const row = cell.parentElement
  if (!viewport || !(row instanceof HTMLTableRowElement)) return
  const pinnedCount =
    (props.selectable ? 1 : 0) + (props.stickyFirstColumn ? 1 : 0)
  if (cell.cellIndex < pinnedCount) return
  const pinnedWidth = Array.from(row.cells)
    .slice(0, pinnedCount)
    .reduce((width, item) => width + item.getBoundingClientRect().width, 0)
  const viewportBounds = viewport.getBoundingClientRect()
  const bounds = cell.getBoundingClientRect()
  const left = viewportBounds.left + viewport.clientLeft + pinnedWidth
  const right = viewportBounds.left + viewport.clientLeft + viewport.clientWidth
  if (bounds.left < left || bounds.width > right - left) {
    viewport.scrollLeft += bounds.left - left
  } else if (bounds.right > right) {
    viewport.scrollLeft += bounds.right - right
  }
}

function onRowClick(row: Row<TFeatures, TData>, event: MouseEvent) {
  emit('rowClick', row.original, event)
  if (event.defaultPrevented) return
  if (!(event.target instanceof Element)) return
  if (
    !event.target.closest(
      'button, a, input, select, textarea, [role="button"], [contenteditable="true"]',
    )
  ) {
    updateSelection(
      row,
      event,
      event.ctrlKey || event.metaKey ? !selection(row).getIsSelected?.() : true,
      event.ctrlKey || event.metaKey,
    )
    const columnIndex =
      event.target.closest<HTMLTableCellElement>('td')?.cellIndex ?? 0
    focusCell(
      rows.value.findIndex((item) => item.id === row.id),
      columnIndex,
      false,
    )
  }
}

function focusCell(
  rowIndex: number,
  columnIndex: number,
  control = true,
  align: 'auto' | 'center' = 'auto',
) {
  const row = rows.value[rowIndex]
  if (!row) return
  pendingFocus.value = { rowId: row.id, columnIndex, control }
  if (props.virtualized) {
    virtualizer.scrollToIndex(rowIndex, { align })
  } else {
    scrollElement.value
      ?.querySelector(`tr[data-index="${rowIndex}"]`)
      ?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
  }
}

function onTableKeydown(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    !(event.target instanceof HTMLElement)
  )
    return
  const target = event.target
  const rowElement = target.closest<HTMLTableRowElement>('tr[data-index]')
  if (!rowElement) {
    if (
      event.key === 'ArrowDown' &&
      target.closest('thead') &&
      rows.value.length
    ) {
      event.preventDefault()
      focusCell(0, target.closest<HTMLTableCellElement>('th')?.cellIndex ?? 0)
    }
    return
  }
  const rowIndex = Number(rowElement.dataset.index)
  const row = rows.value[rowIndex]
  if (!row) return
  emit('rowKeydown', row.original, event)
  if (event.defaultPrevented) return
  const columnIndex = target.closest<HTMLTableCellElement>('td')?.cellIndex ?? 0
  const textInput =
    target instanceof HTMLInputElement && target.type !== 'checkbox'
  if (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  )
    return
  if (event.key === 'Escape' && props.selectable) {
    event.preventDefault()
    clearSelection()
    return
  }
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'a' &&
    !textInput &&
    props.selectable
  ) {
    event.preventDefault()
    tableSelection.value.toggleAllRowsSelected?.(true)
    rangeBase = undefined
    selectionAnchor = row.id
    return
  }
  const keys = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
    'PageUp',
    'PageDown',
  ]
  if (textInput && event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
    event.preventDefault()
    focusCell(
      Math.max(
        0,
        Math.min(rows.value.length - 1, rowIndex + (event.shiftKey ? -1 : 1)),
      ),
      columnIndex,
    )
    return
  }
  if (!keys.includes(event.key)) {
    if (
      (target === rowElement || target.tagName === 'TD') &&
      [' ', 'Enter'].includes(event.key)
    ) {
      event.preventDefault()
      updateSelection(row, event, !selection(row).getIsSelected?.(), true)
    }
    return
  }
  if (
    textInput &&
    ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
  )
    return
  event.preventDefault()
  let nextRow = rowIndex
  let nextColumn = columnIndex
  const pageSize = Math.max(
    1,
    Math.floor(
      ((scrollElement.value?.clientHeight ?? 320) - headerHeight.value) /
        (props.rowHeight ?? 32),
    ),
  )
  if (event.key === 'ArrowUp') nextRow--
  if (event.key === 'ArrowDown') nextRow++
  if (event.key === 'ArrowLeft') nextColumn--
  if (event.key === 'ArrowRight') nextColumn++
  if (event.key === 'PageUp') nextRow -= pageSize
  if (event.key === 'PageDown') nextRow += pageSize
  if (event.key === 'Home') {
    nextColumn = 0
    if (event.ctrlKey || event.metaKey) nextRow = 0
  }
  if (event.key === 'End') {
    nextColumn = columnCount.value - 1
    if (event.ctrlKey || event.metaKey) nextRow = rows.value.length - 1
  }
  nextRow = Math.max(0, Math.min(rows.value.length - 1, nextRow))
  nextColumn = Math.max(0, Math.min(columnCount.value - 1, nextColumn))
  if (event.shiftKey && nextRow !== rowIndex && props.selectable) {
    if (!rangeBase && !selection(row).getIsSelected?.())
      selectionAnchor = row.id
    selectionAnchor ??= row.id
    updateSelection(
      rows.value[nextRow],
      event,
      true,
      event.ctrlKey || event.metaKey,
    )
  } else if (!event.shiftKey) {
    selectionAnchor = rows.value[nextRow].id
    rangeBase = undefined
  }
  focusCell(nextRow, nextColumn)
}

function measureRow(element: Element | ComponentPublicInstance | null) {
  if (props.virtualized && element instanceof HTMLTableRowElement) {
    // Measure after virtual spacers update to avoid clamping scroll mid-patch.
    nextTick(() => {
      if (!element.isConnected) return
      // A table that is not drawn (`display: none`) has rows without a
      // height. That says nothing about them: taken as their height, every
      // row would fit in the view and be rendered when the table is shown.
      const { height } = element.getBoundingClientRect()
      if (height === 0) return
      if (element.dataset.index === '0') measuredRowHeight.value = height
      virtualizer.measure(Number(element.dataset.index))(element)
    })
  }
}

function scrollToIndex(
  index: number,
  align: 'auto' | 'center' | 'end' | 'start' = 'auto',
) {
  if (props.virtualized) {
    virtualizer.scrollToIndex(index, { align })
  } else {
    scrollElement.value
      ?.querySelector(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: align === 'auto' ? 'nearest' : align })
  }
}

/**
 * Measures the height of the rows again. A row is measured when it is drawn;
 * when all rows change at once, by another density, the rows that are not
 * drawn would keep the old height.
 */
function remeasure() {
  const height = scrollElement.value
    ?.querySelector('tr[data-index]')
    ?.getBoundingClientRect().height
  if (height) measuredRowHeight.value = height
}

/**
 * Moves the focus to the cell of a column in a row, and scrolls so that it
 * is in view, not under the header or a pinned column. With `control` the
 * first field or button in the cell gets the focus.
 */
function focusCellOf(
  index: number,
  columnId: string,
  options: { align?: 'auto' | 'center'; control?: boolean } = {},
) {
  const columnIndex = columns.value.findIndex(({ id }) => id === columnId)
  if (columnIndex < 0) return
  if (options.align === 'center') scrollToIndex(index, 'center')
  focusCell(
    index,
    columnIndex + (props.selectable ? 1 : 0),
    options.control ?? false,
    options.align ?? 'auto',
  )
}

// Without a virtualizer the marks need to know where the rows are drawn: from
// the first row on, and as the last one the end of the rows
const slots = useSlots()
const drawnOffsets = shallowRef<number[]>([])
function measureDrawnRows() {
  if (props.virtualized || !slots.marks) return
  const drawn = [
    ...(scrollElement.value?.querySelectorAll<HTMLElement>('tr[data-index]') ??
      []),
  ]
  const last = drawn.at(-1)
  if (!last) {
    drawnOffsets.value = []
    return
  }
  const start = drawn[0].offsetTop
  drawnOffsets.value = [
    ...drawn.map((row) => row.offsetTop - start),
    last.offsetTop + last.offsetHeight - start,
  ]
}
watch(rows, measureDrawnRows, { flush: 'post' })
useResizeObserver(tableBody, measureDrawnRows)

/** The height of all rows together, in px */
const totalHeight = computed(() =>
  props.virtualized ? virtualizer.size.value : (drawnOffsets.value.at(-1) ?? 0),
)

function offsetOf(index: number): number {
  return props.virtualized
    ? virtualizer.offsetOf(index)
    : (drawnOffsets.value[index] ?? 0)
}

/** For the UiScrollMarks in the slot `marks` */
const marksList = computed<UiScrollMarksList>(() => ({
  scroller: scrollElement.value,
  size: totalHeight.value,
  offsetOf,
  scrollToIndex: (index, options) => {
    if (props.virtualized) virtualizer.scrollToIndex(index, options)
    // The header stays in view above the rows, so its height does not count
    else scrollElement.value?.scrollTo({ top: offsetOf(index) })
  },
  scrollBy: virtualizer.scrollBy,
}))

defineExpose({
  scrollElement,
  scrollToIndex,
  rowHeight,
  remeasure,
  focusCell: focusCellOf,
  totalHeight,
  /** Where a row starts, in px from the first row */
  offsetOf,
  /** Scrolls by a number of px, for the user */
  scrollBy: virtualizer.scrollBy,
})
</script>

<style scoped>
.ui-table-panel {
  --ui-table-selection-width: calc(var(--ui-control-height) + 8px);
  overflow: hidden;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  isolation: isolate;
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius-container);
  background: var(--ui-surface);
  color: var(--ui-on-surface);
  font-family: var(--font-family, inherit);
  font-size: var(--ui-font-size);
}

.ui-table-panel__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: var(--ui-border-width) solid var(--ui-border);
}

/* The slot `marks` is placed in the panel */
.ui-table-panel--marks {
  position: relative;
}

.ui-table__marks {
  position: absolute;
  inset-inline: 0;
  pointer-events: none;
}

/* As wide as the marks of UiScrollMarks */
.ui-table__gutter {
  position: absolute;
  inset-inline-start: 0;
  width: 24px;
  background: var(--ui-surface);
}

/* The header goes on in the margin, with its line */
.ui-table__gutter-header {
  box-sizing: border-box;
  border-bottom: var(--ui-border-width) solid var(--ui-border);
  background: var(--ui-table-header-bg);
}

.ui-table__viewport--marks {
  width: calc(100% - 24px);
  margin-inline-start: 24px;
}

.ui-table__viewport {
  overflow-anchor: none;
  min-height: 0;
  flex: 1 1 auto;
}

.ui-table__viewport--virtualized {
  max-height: min(60vh, 640px);
}

.ui-table {
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--ui-font-size);
}

.ui-table__header,
.ui-table__cell {
  height: var(--ui-table-row-height, var(--ui-control-height));
  box-sizing: border-box;
  padding-block: 0;
  padding-inline: var(--ui-control-px);
}

.ui-table__header {
  background: var(--ui-table-header-bg);
  color: var(--ui-table-header-text);
  white-space: nowrap;
  font-size: calc(var(--ui-font-size) - 1px);
  font-weight: var(--ui-table-header-weight);
  border-bottom: var(--ui-border-width) solid var(--ui-border);
}

.ui-table__header-content {
  position: relative;
}

.ui-table__header-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-control-gap);
}

.ui-table__header:has(.ui-table__actions) {
  padding-block: 4px;
}

.ui-table__header-details {
  margin-top: 4px;
  color: var(--ui-muted);
  font-size: 0.75rem;
  font-weight: 400;
}

.ui-table__column-accent {
  position: absolute;
  inset: auto 0 calc(-1 * var(--ui-border-width));
  height: 2px;
}

.ui-table__cell {
  background: var(--ui-table-cell-bg, var(--ui-surface));
  border-bottom: var(--ui-border-width) solid var(--ui-table-row-border);
}

.ui-table__cell--numeric {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.ui-table__header--numeric {
  text-align: right;
}

.ui-table__header--numeric .ui-table__sort-button {
  justify-content: flex-end;
}

.ui-table__header--numeric .ui-table__header-main {
  justify-content: flex-end;
}
.ui-table__sticky-cell {
  position: sticky;
  left: 0;
  z-index: 10;
}

.ui-table--selectable .ui-table__sticky-cell {
  left: var(--ui-table-selection-width);
}

.ui-table__header.ui-table__sticky-cell {
  z-index: 30;
}

.ui-table__sort-button {
  cursor: pointer;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  min-height: calc(
    var(--ui-table-row-height, var(--ui-control-height)) -
      var(--ui-border-width)
  );
  text-align: inherit;
}

.ui-table__sort-button:disabled {
  cursor: default;
}

.ui-table__sort-button:focus-visible,
.ui-table-panel__clear:focus-visible,
.ui-table__header .ui-table__checkbox:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: var(--ui-ring-offset);
}

.ui-table__cell .ui-table__checkbox:focus-visible {
  outline: var(--ui-border-width) solid var(--ui-ring);
  outline-offset: 1px;
}

.ui-table__sort-button .mdi {
  color: var(--ui-primary);
}

.ui-table__sort-button .mdi-unfold-more-horizontal {
  color: var(--ui-muted);
  opacity: 0.4;
}

.ui-table__sort-button:hover .mdi-unfold-more-horizontal {
  opacity: 1;
}

.ui-table__selection {
  position: sticky;
  left: 0;
  z-index: 11;
  box-sizing: border-box;
  width: var(--ui-table-selection-width);
  min-width: var(--ui-table-selection-width);
  max-width: var(--ui-table-selection-width);
  padding: 0;
  text-align: center;
}

.ui-table__selection.ui-table__header {
  z-index: 31;
  border-bottom: var(--ui-border-width) solid var(--ui-border);
}

.ui-table__checkbox {
  appearance: none;
  display: inline-block;
  position: relative;
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  border: var(--ui-border-width) solid
    color-mix(in srgb, var(--ui-contrast) 35%, transparent);
  border-radius: var(--ui-radius-control);
  background: var(--ui-surface);
  vertical-align: middle;
  cursor: pointer;
}

.ui-table__check-target {
  display: grid;
  place-items: center;
  min-height: calc(
    var(--ui-table-row-height, var(--ui-control-height)) -
      var(--ui-border-width)
  );
  cursor: pointer;
}

.ui-table__checkbox:checked,
.ui-table__checkbox:indeterminate {
  border-color: var(--ui-primary);
  background: var(--ui-primary);
}

.ui-table__checkbox:is(:checked, :indeterminate)::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--ui-on-primary);
  mask-position: center;
  mask-size: contain;
  mask-repeat: no-repeat;
}

.ui-table__checkbox:checked::after {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m4 8 3 3 5-6' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
}

.ui-table__checkbox:indeterminate::after {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8h8' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E");
}

.ui-table__checkbox:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.ui-table__row--selectable {
  cursor: pointer;
}

.ui-table__row:hover {
  --ui-table-cell-bg: var(--ui-table-hover-bg);
}

.ui-table__row--selected {
  --ui-table-cell-bg: var(--ui-table-selected-bg);
}

.ui-table__row--selected:hover {
  --ui-table-cell-bg: var(--ui-table-selected-bg);
}

.ui-table__row--selected > td,
.ui-table__cell--selected {
  border-bottom-color: var(--ui-table-selected-row-border);
}

.ui-table__cell--selected {
  background: var(--ui-table-selected-bg);
}

.ui-table__row--selected > :first-child,
.ui-table__cell--selected {
  box-shadow: inset var(--ui-border-width) 0 var(--ui-table-selected-indicator);
}

.ui-table__row:focus-visible {
  outline: none;
}

.ui-table__row .ui-table__cell:focus-visible,
.ui-table__row:focus-visible > .ui-table__cell:first-child {
  border-bottom-color: var(--ui-ring);
  outline: var(--ui-ring-width) var(--ui-table-focus-outline-style)
    var(--ui-ring);
  outline-offset: calc(-1 * var(--ui-ring-width));
}

@media (forced-colors: active) {
  .ui-table__checkbox:is(:checked, :indeterminate) {
    forced-color-adjust: none;
    border-color: Highlight;
    background: Highlight;
  }

  .ui-table__checkbox:is(:checked, :indeterminate)::after {
    background: HighlightText;
  }
}

.ui-table__spacer {
  padding: 0;
  border: 0;
}

/*
 * With `fitColumns`: a drawn cell at the end of each row takes all the room
 * the columns do not need, so they are as narrow as their content. It is
 * not in the document: no cell for assistive technology, nothing to copy.
 * The lines and the colours of a row and of the header go on in it.
 */
.ui-table--fit thead > tr::after,
.ui-table--fit .ui-table__row::after {
  display: table-cell;
  width: 100%;
  content: '';
}

.ui-table--fit thead > tr::after {
  border-bottom: var(--ui-border-width) solid var(--ui-border);
  background: var(--ui-table-header-bg);
}

.ui-table--fit .ui-table__row::after {
  border-bottom: var(--ui-border-width) solid var(--ui-table-row-border);
  background: var(--ui-table-cell-bg, var(--ui-surface));
}

.ui-table--fit .ui-table__row--selected::after {
  border-bottom-color: var(--ui-table-selected-row-border);
}

/* As high as a row, so the rows keep their rhythm */
.ui-table__note > td {
  height: var(--ui-table-row-height, var(--ui-control-height));
  box-sizing: border-box;
  padding: 0;
  background: var(--ui-surface);
}

.ui-table-panel__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  min-height: calc(var(--ui-control-height) + 8px + var(--ui-border-width));
  box-sizing: border-box;
  padding: 4px var(--ui-control-px);
  border-top: var(--ui-border-width) solid var(--ui-border);
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.ui-table-panel__footer strong {
  color: var(--ui-primary);
  font-weight: 600;
}

.ui-table-panel__hint {
  margin-left: auto;
}

.ui-table-panel__clear {
  border: 0;
  min-height: var(--ui-control-height);
  padding: 0;
  background: transparent;
  color: var(--ui-primary);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
</style>
