<template>
  <div
    class="table-cell-editable ui-table__editor-group"
    :class="{ 'table-cell-editable--modified': modified }"
    :style="columns ? { gridTemplateColumns: columns } : undefined"
  >
    <!--
      A text input: Edge ignores the English locale and may use a comma as
      the decimal separator. The text is read as a number with a point, or
      not at all: see readValueInput.
    -->
    <input
      :id="valueInputId"
      :aria-label="`Value for ${props.id} at ${toHumanReadableDateTime(props.item.date)}`"
      :data-edit-date="props.item.date.toISOString()"
      :data-edit-series-id="props.id"
      data-edit-field="y"
      v-model="valueText"
      class="ui-table__input ui-table__input--numeric"
      :class="{
        'ui-table__input--active': props.focusedField === 'y',
        'ui-table__input--modified': modified,
        'table-cell-editable__input--missing': valueMissing || valueInvalid,
      }"
      type="text"
      inputmode="decimal"
      placeholder="value"
      :readonly="saving"
      :aria-invalid="valueMissing || valueInvalid ? 'true' : undefined"
      :aria-describedby="valueNoteId"
      :title="valueInvalid ? t('timeSeriesTable.valueNotNumber') : undefined"
      @input="editItem('y')"
      @focus="emit('focus-field', 'y')"
      @blur="emit('focus-field', undefined)"
    />
    <span v-if="valueInvalid" :id="valueInvalidId" class="tw:sr-only">{{
      t('timeSeriesTable.valueNotNumber')
    }}</span>
    <span v-else-if="valueMissing" :id="valueMissingId" class="tw:sr-only">{{
      t('timeSeriesTable.valueNeeded')
    }}</span>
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
      :aria-disabled="saving ? 'true' : undefined"
      @mousedown="keepFlag"
      @keydown="keepFlag"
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
      :readonly="saving"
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
import {
  isInvalidValue,
  isSameValueInput,
  toCellValue,
  toValueText,
} from '@/lib/input/valueInput'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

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
  /**
   * A cell without an event with a comment or a flag and no value: it is not saved as it
   * is, and the field for the value says so
   */
  valueMissing?: boolean
  /**
   * The series is being saved: what is typed now would not be in the save
   * and be gone after it. The fields can be read and keep the focus, and
   * can't be changed.
   */
  saving?: boolean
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
const valueMissingId = `${inputIdPrefix}-value-missing`
const valueInvalidId = `${inputIdPrefix}-value-invalid`
const { t } = useI18n()

const currentItem = ref<Partial<TableSeriesData>>({
  ...(props.item[props.id] as Partial<TableSeriesData>),
})

/**
 * The text of the field for the value. It is kept as it is typed: text that
 * is not a number stays to be corrected, and is the value of the cell until
 * then, so that the table knows it can't be saved.
 */
const valueText = ref(toValueText(currentItem.value.y))
const valueInvalid = computed(() => isInvalidValue(currentItem.value.y))
const valueNoteId = computed(() => {
  if (valueInvalid.value) return valueInvalidId
  return props.valueMissing ? valueMissingId : undefined
})

watch(
  () => props.item[props.id],
  (value) => {
    currentItem.value =
      value instanceof Date ? {} : { ...(value as Partial<TableSeriesData>) }
    // Not while the text stands for the value: "12.50" stays as typed
    if (!isSameValueInput(valueText.value, currentItem.value.y)) {
      valueText.value = toValueText(currentItem.value.y)
    }
  },
)

/** A list of choices has no read-only state: it does not open or change */
function keepFlag(event: MouseEvent | KeyboardEvent) {
  if (!props.saving) return
  if (event instanceof KeyboardEvent && event.key === 'Tab') return
  event.preventDefault()
}

function editItem(field: TableSeriesField) {
  if (field === 'y') {
    currentItem.value.y = toCellValue(valueText.value) as TableSeriesData['y']
  }
  const updatedItem = {
    date: props.item.date,
    [props.id]: currentItem.value,
  }
  emit('update:item', updatedItem, field)
}
</script>

<style scoped>
/* Not by colour alone: the field is also said to be invalid, with why */
.table-cell-editable__input--missing {
  border-color: var(--ui-error);
  outline: var(--ui-border-width) solid var(--ui-error);
  outline-offset: calc(-2 * var(--ui-border-width));
}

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
