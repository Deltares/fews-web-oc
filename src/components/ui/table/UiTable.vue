<template>
  <div
    ref="scrollElement"
    class="ui-table__viewport tw:w-full tw:overflow-auto"
    :class="{ 'ui-table__viewport--virtualized': virtualized }"
    :style="viewportStyle"
  >
    <table
      class="ui-table tw:w-full tw:border-collapse tw:text-left tw:text-sm"
      :aria-label="ariaLabel"
    >
      <thead class="tw:sticky tw:top-0 tw:z-20 tw:bg-surface">
        <tr
          v-for="headerGroup in table.getHeaderGroups()"
          :key="headerGroup.id"
        >
          <th
            v-for="header in headerGroup.headers"
            :key="header.id"
            :colspan="header.colSpan"
            :aria-sort="
              header.column.getIsSorted() === 'asc'
                ? 'ascending'
                : header.column.getIsSorted() === 'desc'
                  ? 'descending'
                  : undefined
            "
            :class="{
              'ui-table__sticky-cell':
                stickyFirstColumn &&
                table.getVisibleLeafColumns()[0]?.id === header.column.id,
            }"
            class="ui-table__header tw:border-b tw:border-border tw:px-3 tw:text-on-surface tw:font-medium"
          >
            <slot :name="`header-${header.column.id}`" :header="header">
              <button
                v-if="header.column.getCanSort()"
                type="button"
                class="ui-table__sort-button tw:inline-flex tw:items-center tw:gap-2 tw:text-inherit"
                :aria-label="`Sort by ${header.column.id}`"
                @click="header.column.getToggleSortingHandler()?.($event)"
              >
                <FlexRender :header="header" />
                <span aria-hidden="true">
                  {{
                    header.column.getIsSorted() === 'asc'
                      ? '↑'
                      : header.column.getIsSorted() === 'desc'
                        ? '↓'
                        : ''
                  }}
                </span>
              </button>
              <FlexRender v-else :header="header" />
            </slot>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="rows.length === 0">
          <td
            :colspan="table.getVisibleLeafColumns().length"
            class="tw:px-3 tw:py-4 tw:text-center tw:text-muted"
          >
            <slot name="empty">No rows</slot>
          </td>
        </tr>
        <template v-else>
          <tr v-if="topPadding > 0" aria-hidden="true">
            <td
              :colspan="table.getVisibleLeafColumns().length"
              class="ui-table__spacer"
              :style="{ height: `${topPadding}px` }"
            />
          </tr>
          <tr
            v-for="{ row } in renderedRows"
            :key="row.id"
            class="ui-table__row tw:border-b tw:border-border"
            :class="{
              'ui-table__row--selected': row.getIsSelected(),
              'ui-table__row--selectable': selectable && row.getCanSelect(),
            }"
            :aria-selected="selectable ? row.getIsSelected() : undefined"
            @click="onRowClick(row, $event)"
          >
            <td
              v-for="cell in row.getVisibleCells()"
              :key="cell.id"
              :class="{
                'ui-table__sticky-cell':
                  stickyFirstColumn &&
                  table.getVisibleLeafColumns()[0]?.id === cell.column.id,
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
              :colspan="table.getVisibleLeafColumns().length"
              class="ui-table__spacer"
              :style="{ height: `${bottomPadding}px` }"
            />
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts" generic="TData extends RowData">
import { computed, ref } from 'vue'
import type { Row, RowData, Table } from '@tanstack/vue-table'
import { FlexRender } from '@tanstack/vue-table'
import { useVirtualizer } from '@tanstack/vue-virtual'
import { uiTableFeatures } from './features'

export type UiTableInstance<TData extends RowData> = Pick<
  Table<typeof uiTableFeatures, TData>,
  'getHeaderGroups' | 'getRowModel' | 'getVisibleLeafColumns'
>

interface Props {
  table: UiTableInstance<TData>
  virtualized?: boolean
  rowHeight?: number
  height?: string | number
  stickyFirstColumn?: boolean
  selectable?: boolean
  ariaLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  virtualized: false,
  rowHeight: 32,
  stickyFirstColumn: false,
  selectable: false,
  ariaLabel: 'Data table',
})

const emit = defineEmits<{
  rowClick: [row: TData, event: MouseEvent]
}>()

const scrollElement = ref<HTMLDivElement | null>(null)
const rows = computed(() => props.table.getRowModel().rows)
const virtualizer = useVirtualizer(
  computed(() => ({
    getScrollElement: () => scrollElement.value,
    count: rows.value.length,
    estimateSize: () => props.rowHeight,
    overscan: 8,
  })),
)

const virtualRows = computed(() => virtualizer.value.getVirtualItems())
const renderedRows = computed(() =>
  props.virtualized
    ? virtualRows.value.flatMap((virtualRow) => {
        const row = rows.value[virtualRow.index]
        return row ? [{ row, index: virtualRow.index }] : []
      })
    : rows.value.map((row, index) => ({ row, index })),
)
const topPadding = computed(() =>
  props.virtualized ? (virtualRows.value[0]?.start ?? 0) : 0,
)
const bottomPadding = computed(() => {
  if (!props.virtualized) return 0
  const lastRow = virtualRows.value.at(-1)
  return lastRow ? virtualizer.value.getTotalSize() - lastRow.end : 0
})
const viewportStyle = computed(() => {
  if (props.height === undefined) return undefined
  return {
    height:
      typeof props.height === 'number' ? `${props.height}px` : props.height,
  }
})

function onRowClick(
  row: Row<typeof uiTableFeatures, TData>,
  event: MouseEvent,
) {
  if (
    props.selectable &&
    row.getCanSelect() &&
    event.target instanceof Element &&
    !event.target.closest('button, a, input, select, textarea, [role="button"]')
  ) {
    row.toggleSelected()
  }
  emit('rowClick', row.original, event)
}

function scrollToIndex(
  index: number,
  align: 'auto' | 'center' | 'end' | 'start' = 'auto',
) {
  virtualizer.value.scrollToIndex(index, { align })
}

defineExpose({ scrollElement, scrollToIndex })
</script>

<style scoped>
.ui-table__viewport--virtualized {
  max-height: min(60vh, 640px);
}

.ui-table__header {
  height: var(--ui-table-row-height, 32px);
}

.ui-table__cell {
  height: var(--ui-table-row-height, 32px);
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
  background-color: var(--ui-active);
}

.ui-table__spacer {
  padding: 0;
  border: 0;
}

:global([data-density='comfortable']) .ui-table__header,
:global([data-density='comfortable']) .ui-table__cell {
  --ui-table-row-height: 40px;
}

:global([data-density='touch']) .ui-table__header,
:global([data-density='touch']) .ui-table__cell {
  --ui-table-row-height: 48px;
}
</style>
