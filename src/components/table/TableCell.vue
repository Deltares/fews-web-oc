<template>
  <span
    v-if="tableSeriesDatum"
    class="table-cell-with-flag"
    :class="{
      'table-cell-with-flag--empty': !hasValue,
      'table-cell--starts-group': startsGroup,
    }"
  >
    <!-- Marks come before the value, so the numbers of a column stay aligned -->
    <UiIcon
      v-if="tableSeriesDatum.comment"
      name="mdi-comment-outline"
      class="table-cell__icon comment-icon"
      :label="texts.comment"
    />
    <UiIcon
      v-if="!hasValue && isEdited"
      name="mdi-pencil-outline"
      class="table-cell__icon"
      :label="texts.edited"
    />
    <template v-if="markShape">
      <svg
        class="table-cell__mark"
        :data-shape="markShape"
        viewBox="0 0 12 12"
        aria-hidden="true"
        :style="{ fill: tableSeriesDatum.flagColor }"
      >
        <polygon v-if="markShape === 'triangle'" points="6,1 11.5,11 0.5,11" />
        <polygon
          v-else-if="markShape === 'diamond'"
          points="6,0.5 11.5,6 6,11.5 0.5,6"
        />
        <circle v-else cx="6" cy="6" r="5" />
      </svg>
      <span class="tw:sr-only">{{ markText }}: </span>
    </template>
    <span v-if="hasValue" class="value">{{ valueText }}</span>
    <template v-else>
      <span class="value table-cell__dash" aria-hidden="true">–</span>
      <span class="tw:sr-only">{{ texts.noValue }}</span>
    </template>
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
import { formatColumnValue } from '@/lib/table/columnFormat'
import { computed, inject } from 'vue'
import { defaultTableCellTexts, tableCellTextsKey } from './tableCellTexts'

interface Props {
  id: string
  item: TableData
  /** The decimals of the column: values with fewer get zeros */
  decimals?: number
  /** The column is the first of a group, or the first after one */
  startsGroup?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  decimals: undefined,
  startsGroup: false,
})
const injectedTexts = inject(tableCellTextsKey, undefined)
const texts = computed(() => injectedTexts?.value ?? defaultTableCellTexts)

function isTableSeriesData(
  item: TableData[keyof TableData],
): item is Partial<TableSeriesData> {
  return (item as Partial<TableSeriesData>).y !== undefined
}

const tableSeriesDatum = computed(() => {
  if (
    props.item[props.id] !== undefined &&
    isTableSeriesData(props.item[props.id])
  ) {
    return props.item[props.id] as Partial<TableSeriesData>
  }
  return undefined
})

// The dash of a cell without a value is only drawn: the data keeps `null`
const hasValue = computed(
  () => !!tableSeriesDatum.value && hasCellValue(tableSeriesDatum.value),
)
// Zeros are added to the text, the value itself is never rounded
const valueText = computed(() => {
  const value = tableSeriesDatum.value?.y
  return typeof value === 'number' && props.decimals !== undefined
    ? formatColumnValue(value, props.decimals)
    : value
})
const isEdited = computed(
  () => !!tableSeriesDatum.value && isEditedCell(tableSeriesDatum.value),
)
const markShape = computed(() =>
  tableSeriesDatum.value ? getCellMarkShape(tableSeriesDatum.value) : undefined,
)
const markText = computed(() => {
  const flagEdit = tableSeriesDatum.value?.flagEdit
  return flagEdit ? texts.value.quality[flagEdit] : ''
})
</script>

<style scoped>
.table-cell-with-flag {
  z-index: -1;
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

.table-cell__dash {
  color: var(--ui-muted);
}

.value {
  display: inline-block;
  line-height: 100%;
  min-width: 10px;
}
</style>
