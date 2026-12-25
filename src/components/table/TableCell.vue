<template>
  <!--
    Only the value is text. The dash of a cell without a value, the zeros a
    value gets for the decimals of its column and the marks are drawn, with a
    name for screen readers: copying cells gives the values as they are.
  -->
  <span v-if="cell" class="table-cell-with-flag" :class="cell.groupClass">
    <!--
      Marks come before the value, so the numbers of a column stay aligned.
      Most cells have none: one block, so those cells are two nodes less.
    -->
    <template v-if="cell.hasMarks">
      <UiIcon
        v-if="cell.datum.comment"
        name="mdi-comment-outline"
        class="table-cell__icon comment-icon"
        :label="cell.texts.comment"
      />
      <UiIcon
        v-if="cell.isEditedEmpty"
        name="mdi-pencil-outline"
        class="table-cell__icon"
        :label="cell.texts.edited"
      />
      <svg
        v-if="cell.shape"
        class="table-cell__mark"
        :data-shape="cell.shape"
        viewBox="0 0 12 12"
        role="img"
        :aria-label="cell.markText"
        :style="{ fill: cell.datum.flagColor }"
      >
        <polygon v-if="cell.shape === 'triangle'" points="6,1 11.5,11 0.5,11" />
        <polygon
          v-else-if="cell.shape === 'diamond'"
          points="6,0.5 11.5,6 6,11.5 0.5,6"
        />
        <circle v-else cx="6" cy="6" r="5" />
      </svg>
    </template>
    <!-- The zeros for the decimals of the column are drawn after the value -->
    <span
      v-if="cell.hasValue"
      class="value"
      :data-padding="cell.padding || undefined"
      >{{ cell.datum.y }}</span
    >
    <svg
      v-else
      class="table-cell__dash"
      viewBox="0 0 8 12"
      role="img"
      :aria-label="cell.texts.noValue"
    >
      <line x1="0.5" y1="7" x2="7.5" y2="7" />
    </svg>
  </span>
</template>

<script setup lang="ts">
// The flag colours; App.vue has them too, the component gallery has not
import '@/assets/fews-flags.css'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'
import {
  getCellMarkShape,
  hasCellValue,
  isEditedCell,
} from '@/lib/table/cellMark'
import { getColumnPadding } from '@/lib/table/columnFormat'
import { computed, inject } from 'vue'
import { tableCellColumnsKey } from './tableCellColumns'
import { defaultTableCellTexts, tableCellTextsKey } from './tableCellTexts'

interface Props {
  id: string
  item: TableData
}

const props = defineProps<Props>()
// The decimals of the column and whether it starts a group, from the table
const columns = inject(tableCellColumnsKey, undefined)
const injectedTexts = inject(tableCellTextsKey, undefined)

// One computed for all of the cell: cells are made and removed all the time
// while the table scrolls
const cell = computed(() => {
  const item = props.item[props.id]
  if (item === undefined || item instanceof Date || item.y === undefined) {
    return undefined
  }
  const datum: Partial<TableSeriesData> = item
  // The dash of a cell without a value is only drawn: the data keeps `null`
  const hasValue = hasCellValue(datum)
  const shape = getCellMarkShape(datum)
  const isEditedEmpty = !hasValue && isEditedCell(datum)
  const column = columns?.value.get(props.id)
  const texts = injectedTexts?.value ?? defaultTableCellTexts
  return {
    datum,
    texts,
    groupClass: column?.startsGroup ? 'table-cell--starts-group' : undefined,
    hasValue,
    shape,
    markText:
      shape && datum.flagEdit ? texts.quality[datum.flagEdit] : undefined,
    isEditedEmpty,
    hasMarks: Boolean(datum.comment) || isEditedEmpty || shape !== undefined,
    // Zeros are added after the value, the value itself is never rounded
    padding:
      hasValue && column
        ? getColumnPadding(datum.y as number, column.decimals)
        : '',
  }
})
</script>

<style scoped>
.table-cell-with-flag {
  width: 100%;
  display: inline-block;
  white-space: nowrap;
}

/* The shape tells the quality, the colour is the one of the flag */
.table-cell__mark {
  display: inline-block;
  width: 11px;
  height: 11px;
  margin: auto 3px;
  overflow: visible;
  vertical-align: -1px;
  stroke: currentColor;
  stroke-width: 1px;
  stroke-linejoin: round;
}

.table-cell__icon {
  margin: 2px;
  color: var(--ui-muted);
}

/* A drawing of a dash: it has a name and is not text */
.table-cell__dash {
  display: inline-block;
  width: 0.55em;
  height: 0.825em;
  min-width: 10px;
  color: var(--ui-muted);
  vertical-align: -1px;
  stroke: currentColor;
  stroke-width: 1px;
}

.value[data-padding]::after {
  content: attr(data-padding);
}

.value {
  display: inline-block;
  line-height: 100%;
  min-width: 10px;
}
</style>
