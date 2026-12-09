<template>
  <div
    class="table-cell-editable"
    :class="{ 'table-cell-editable--modified': modified }"
  >
    <!-- Use a text input because Edge ignores the English locale and may use a comma as the decimal separator. -->
    <input
      :id="valueInputId"
      :aria-label="`Value for ${props.id} at ${props.item.date.toISOString()}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="y"
      v-model.number="currentItem.y"
      class="table-cell-edit table-cell-edit--value"
      :class="{
        'table-cell-edit--column-focused': props.focusedField === 'y',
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
      :aria-label="`Flag quality for ${props.id} at ${props.item.date.toISOString()}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="flagEdit"
      class="table-cell-edit"
      :class="{
        'table-cell-edit--column-focused': props.focusedField === 'flagEdit',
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
      :aria-label="`Comment for ${props.id} at ${props.item.date.toISOString()}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="comment"
      v-model="currentItem.comment"
      class="table-cell-edit table-cell-edit--comment"
      :class="{
        'table-cell-edit--column-focused': props.focusedField === 'comment',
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
.table-cell-editable {
  position: relative;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  border-radius: 4px;
  background-color: color-mix(in srgb, var(--ui-primary) 2%, var(--ui-surface));
}

.table-cell-editable--modified {
  box-shadow: inset 2px 0 var(--ui-primary);
}

.table-cell-editable--modified input.table-cell-edit--value {
  font-weight: 600;
}

.table-cell-edit {
  box-sizing: border-box;
  display: block;
  flex: 0 0 auto;
  min-width: 0;
  height: 30px;
  min-height: 30px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 4px;
  background-color: transparent;
  color: currentColor;
  font: inherit;
  line-height: 26px;
  transition:
    border-color 120ms ease,
    background-color 120ms ease;
}

.table-cell-edit:hover:not(:focus-visible) {
  border-color: var(--ui-border);
  background-color: var(--ui-surface);
}

.table-cell-edit:focus-visible,
.table-cell-edit--column-focused {
  border-color: transparent;
  outline: 1px solid var(--ui-ring);
  outline-offset: -1px;
  background-color: var(--ui-surface);
}

input.table-cell-edit--value {
  width: 10ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

input.table-cell-edit--comment {
  flex: 1 0 10ch;
  width: 0;
}

select.table-cell-edit {
  /* Persistent Unreliable */
  max-width: 21ch;
  color: var(--ui-muted);
  font-size: 0.8125rem;
}

.table-cell-edit::placeholder {
  color: var(--ui-muted);
  opacity: 0.55;
}

select.table-cell-edit > option {
  background-color: var(--ui-surface);
  color: var(--ui-on-surface);
}
</style>
