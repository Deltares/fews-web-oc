<template>
  <div
    ref="scrollElement"
    class="ui-table__viewport tw:w-full tw:overflow-auto"
    :class="{
      'ui-table__viewport--virtualized': virtualized && height === undefined,
    }"
    :style="viewportStyle"
  >
    <table
      class="ui-table tw:w-full tw:border-collapse tw:text-left tw:text-sm"
      :aria-label="ariaLabel"
    >
      <thead ref="tableHeader" class="tw:sticky tw:top-0 tw:z-20 tw:bg-surface">
        <tr
          v-for="headerGroup in table.getHeaderGroups()"
          :key="headerGroup.id"
        >
          <th
            v-for="header in headerGroup.headers"
            :key="header.id"
            :colspan="header.colSpan"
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
            }"
            class="ui-table__header tw:border-b tw:border-border tw:px-3 tw:text-on-surface tw:font-medium"
          >
            <slot
              v-if="!header.isPlaceholder"
              :name="`header-${header.column.id}`"
              :header="header"
            >
              <button
                v-if="sortableColumn(header.column).getCanSort?.()"
                type="button"
                class="ui-table__sort-button tw:inline-flex tw:items-center tw:gap-2 tw:text-inherit"
                @click="
                  sortableColumn(header.column).getToggleSortingHandler?.()?.(
                    $event,
                  )
                "
              >
                <FlexRender :header="header" />
                <i
                  v-if="sortableColumn(header.column).getIsSorted?.()"
                  class="mdi"
                  :class="
                    sortableColumn(header.column).getIsSorted?.() === 'asc'
                      ? 'mdi-arrow-up'
                      : 'mdi-arrow-down'
                  "
                  aria-hidden="true"
                />
              </button>
              <FlexRender v-else :header="header" />
            </slot>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="rows.length === 0">
          <td
            :colspan="columns.length"
            class="tw:px-3 tw:py-4 tw:text-center tw:text-muted"
          >
            <slot name="empty">No rows</slot>
          </td>
        </tr>
        <template v-else>
          <tr v-if="topPadding > 0" aria-hidden="true">
            <td
              :colspan="columns.length"
              class="ui-table__spacer"
              :style="{ height: `${topPadding}px` }"
            />
          </tr>
          <tr
            v-for="{ row, index } in renderedRows"
            :key="row.id"
            :ref="measureRow"
            :data-index="index"
            :style="{ scrollMarginTop: `${headerHeight}px` }"
            class="ui-table__row tw:border-b tw:border-border"
            :class="{
              'ui-table__row--selected': selection(row).getIsSelected?.(),
              'ui-table__row--selectable': canSelect(row),
            }"
            :aria-selected="
              canSelect(row) ? selection(row).getIsSelected?.() : undefined
            "
            :tabindex="canSelect(row) ? 0 : undefined"
            @click="onRowClick(row, $event)"
            @keydown="onRowKeydown(row, $event)"
          >
            <td
              v-for="cell in visibleCells(row)"
              :key="cell.id"
              :class="{
                'ui-table__sticky-cell':
                  stickyFirstColumn && firstColumnId === cell.column.id,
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
          <tr v-if="bottomPadding > 0" aria-hidden="true">
            <td
              :colspan="columns.length"
              class="ui-table__spacer"
              :style="{ height: `${bottomPadding}px` }"
            />
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<script
  setup
  lang="ts"
  generic="TFeatures extends TableFeatures, TData extends RowData"
>
import { computed, ref, watchEffect, type ComponentPublicInstance } from 'vue'
import { useElementBounding } from '@vueuse/core'
import type {
  Column,
  Column_RowSorting,
  Row,
  Row_ColumnVisibility,
  Row_RowSelection,
  RowData,
  Table,
  Table_ColumnVisibility,
  TableFeatures,
} from '@tanstack/vue-table'
import { FlexRender } from '@tanstack/vue-table'
import { useVirtualizer } from '@tanstack/vue-virtual'

interface Props {
  table: Table<TFeatures, TData>
  virtualized?: boolean
  rowHeight?: number
  height?: string | number
  stickyFirstColumn?: boolean
  selectable?: boolean
  ariaLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  virtualized: false,
  stickyFirstColumn: false,
  selectable: false,
  ariaLabel: 'Data table',
})

const emit = defineEmits<{
  rowClick: [row: TData, event: MouseEvent]
}>()

watchEffect(() => {
  if (props.selectable && !props.table.options.features.rowSelectionFeature) {
    throw new Error('UiTable selectable requires TanStack rowSelectionFeature')
  }
})

const scrollElement = ref<HTMLDivElement | null>(null)
const tableHeader = ref<HTMLTableSectionElement | null>(null)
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
const virtualizer = useVirtualizer(
  computed(() => ({
    enabled: props.virtualized,
    getScrollElement: () => scrollElement.value,
    count: rows.value.length,
    estimateSize: () => props.rowHeight ?? 32,
    getItemKey: (index: number) => rows.value[index].id,
    scrollMargin: headerHeight.value,
    scrollPaddingStart: headerHeight.value,
    useAnimationFrameWithResizeObserver: true,
    overscan: 8,
  })),
)

const virtualRows = computed(() => virtualizer.value.getVirtualItems())
const renderedRows = computed(() =>
  props.virtualized
    ? virtualRows.value.map((virtualRow) => ({
        row: rows.value[virtualRow.index],
        index: virtualRow.index,
      }))
    : rows.value.map((row, index) => ({ row, index })),
)
const topPadding = computed(() =>
  props.virtualized
    ? Math.max(0, (virtualRows.value[0]?.start ?? 0) - headerHeight.value)
    : 0,
)
const bottomPadding = computed(() => {
  if (!props.virtualized) return 0
  const lastRow = virtualRows.value.at(-1)
  return lastRow
    ? virtualizer.value.getTotalSize() - (lastRow.end - headerHeight.value)
    : 0
})
const viewportStyle = computed(() => ({
  height: typeof props.height === 'number' ? `${props.height}px` : props.height,
  '--ui-table-row-height': props.rowHeight ? `${props.rowHeight}px` : undefined,
}))

function sortableColumn(column: Column<TFeatures, TData>) {
  const result: Column<TFeatures, TData> &
    Partial<Column_RowSorting<TFeatures, TData>> = column
  return result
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

function toggleSelection(
  row: Row<TFeatures, TData>,
  event: MouseEvent | KeyboardEvent,
) {
  selection(row).getToggleSelectedHandler?.()({
    target: { checked: !selection(row).getIsSelected?.() },
    nativeEvent: event,
    shiftKey: event.shiftKey,
  })
}

function onRowClick(row: Row<TFeatures, TData>, event: MouseEvent) {
  if (
    canSelect(row) &&
    event.target instanceof Element &&
    !event.target.closest('button, a, input, select, textarea, [role="button"]')
  ) {
    toggleSelection(row, event)
  }
  emit('rowClick', row.original, event)
}

function onRowKeydown(row: Row<TFeatures, TData>, event: KeyboardEvent) {
  if (
    canSelect(row) &&
    event.target === event.currentTarget &&
    (event.key === ' ' || event.key === 'Enter')
  ) {
    event.preventDefault()
    toggleSelection(row, event)
  }
}

function measureRow(element: Element | ComponentPublicInstance | null) {
  if (props.virtualized && element instanceof HTMLTableRowElement) {
    virtualizer.value.measureElement(element)
  }
}

function scrollToIndex(
  index: number,
  align: 'auto' | 'center' | 'end' | 'start' = 'auto',
) {
  if (props.virtualized) {
    virtualizer.value.scrollToIndex(index, { align })
  } else {
    scrollElement.value
      ?.querySelector(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: align === 'auto' ? 'nearest' : align })
  }
}

defineExpose({ scrollElement, scrollToIndex })
</script>

<style scoped>
.ui-table__viewport {
  overflow-anchor: none;
}

.ui-table__viewport--virtualized {
  max-height: min(60vh, 640px);
}

.ui-table__header,
.ui-table__cell {
  height: var(--ui-table-row-height, var(--ui-control-height));
}

.ui-table__sticky-cell {
  position: sticky;
  left: 0;
  z-index: 10;
  background-color: var(--ui-surface);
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
}

.ui-table__row--selectable {
  cursor: pointer;
}

.ui-table__row--selectable:hover {
  background-color: var(--ui-hover);
}

.ui-table__row--selected {
  background-color: var(--ui-active);
}

.ui-table__row--selected .ui-table__sticky-cell {
  background-color: color-mix(
    in srgb,
    var(--ui-primary) 12%,
    var(--ui-surface)
  );
}

.ui-table__row:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: -2px;
}

.ui-table__spacer {
  padding: 0;
  border: 0;
}
</style>
