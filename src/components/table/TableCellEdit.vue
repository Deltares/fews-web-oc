<template>
  <div
    class="table-cell-editable ui-table__editor-group"
    :class="{ 'table-cell-editable--modified': modified }"
    :style="columns ? { gridTemplateColumns: columns } : undefined"
  >
    <!-- Use a text input because Edge ignores the English locale and may use a comma as the decimal separator. -->
    <input
      :id="valueInputId"
      :aria-label="`Value for ${props.id} at ${toHumanReadableDateTime(props.item.date)}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="y"
      v-model.number="currentItem.y"
      class="ui-table__input ui-table__input--numeric"
      :class="{
        'ui-table__input--active': props.focusedField === 'y',
        'ui-table__input--modified': modified,
      }"
      type="text"
      inputmode="decimal"
      placeholder="value"
      @input="editItem('y')"
      @focus="emit('focus-field', 'y')"
      @blur="emit('focus-field', undefined)"
    />
    <select
      :id="flagInputId"
      :aria-label="`Flag quality for ${props.id} at ${toHumanReadableDateTime(props.item.date)}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="flagEdit"
      class="ui-table__input"
      :class="{
        'ui-table__input--active': props.focusedField === 'flagEdit',
      }"
      v-model="currentItem.flagEdit"
      @change="editItem('flagEdit')"
      @focus="emit('focus-field', 'flagEdit')"
      @blur="emit('focus-field', undefined)"
    >
      <option
        v-for="flagEdit in possibleFlagEdits"
        :key="flagEdit"
        :value="flagEdit"
      >
        {{ flagEdit }}
      </option>
    </select>
    <input
      :id="commentInputId"
      :aria-label="`Comment for ${props.id} at ${toHumanReadableDateTime(props.item.date)}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="comment"
      v-model="currentItem.comment"
      class="ui-table__input"
      :class="{
        'ui-table__input--active': props.focusedField === 'comment',
      }"
      type="text"
      placeholder="comment"
      @input="editItem('comment')"
      @focus="emit('focus-field', 'comment')"
      @blur="emit('focus-field', undefined)"
    />
  </div>
</template>

<script setup lang="ts">
import { toHumanReadableDateTime } from '@/lib/date'
import type {
  TableData,
  TableSeriesData,
  TableSeriesField,
} from '@/lib/table/tableData'
import { ref, watch } from 'vue'

// Required for TS to enforce the exact values of the flagEdit field
const tempPossibleFlagEdits: Record<
  NonNullable<TableSeriesData['flagEdit']>,
  undefined
> = {
  Reliable: undefined,
  Doubtful: undefined,
  Unreliable: undefined,
  'Persistent Unreliable': undefined,
  'Accumulation Reset': undefined,
}
const possibleFlagEdits = Object.keys(tempPossibleFlagEdits)

interface Props {
  id: string
  item: TableData
  focusedField?: TableSeriesField
  modified?: boolean
  /** The widths of the three fields, as a grid template of the column */
  columns?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:item': [item: TableData, field: TableSeriesField]
  'focus-field': [field: TableSeriesField | undefined]
}>()
const safeSeriesId = props.id.replace(/[^a-zA-Z0-9_-]/g, '-')
const inputIdPrefix = `table-cell-${props.item.date.getTime()}-${safeSeriesId}`
const valueInputId = `${inputIdPrefix}-value`
const flagInputId = `${inputIdPrefix}-flag-quality`
const commentInputId = `${inputIdPrefix}-comment`

const currentItem = ref<Partial<TableSeriesData>>({
  ...(props.item[props.id] as Partial<TableSeriesData>),
})

watch(
  () => props.item[props.id],
  (value) => {
    currentItem.value =
      value instanceof Date ? {} : { ...(value as Partial<TableSeriesData>) }
  },
)

function editItem(field: TableSeriesField) {
  const updatedItem = {
    date: props.item.date,
    [props.id]: currentItem.value,
  }
  emit('update:item', updatedItem, field)
}
</script>

<style scoped>
/*
 * A change that is not saved: a bar over the full height of the cell, flush
 * with its left edge, and a bold number. The line of a run of flags is
 * thinner, has the colour of its flag and stands away from the edge.
 */
.table-cell-editable--modified::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 4px;
  background: var(--ui-primary);
  pointer-events: none;
}

.table-cell-editable--modified .ui-table__input--modified {
  font-weight: 700;
}
</style>
