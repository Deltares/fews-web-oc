<template>
  <section
    data-testid="ui-frame"
    :data-theme="theme"
    :data-density="density"
    class="inline-edit"
  >
    <UiTable
      ref="tableRef"
      :table="table"
      selectable
      sticky-first-column
      aria-label="Alphen water level"
      @row-keydown="onRowKeydown"
    >
      <template #toolbar>
        <div class="ui-table__heading">
          <div class="ui-table__title">
            Alphen water level
            <span
              class="ui-table__badge"
              :aria-hidden="!editing"
              :style="{ visibility: editing ? 'visible' : 'hidden' }"
              >Editing</span
            >
          </div>
          <span class="ui-table__description">
            <template v-if="editing"
              >Type in a value or comment cell, or press Enter or F2. An edit in
              a selected row applies to every selected row.</template
            >
            <template v-else
              >Edit values, flags and comments in place.</template
            >
          </span>
        </div>
        <div class="inline-edit__actions">
          <template v-if="editing">
            <UiButton @click="discard">Discard</UiButton>
            <UiButton
              variant="filled"
              :disabled="changedCount === 0 && !handle.state.editing"
              @click="save"
            >
              Save changes
            </UiButton>
          </template>
          <UiButton
            v-else
            ref="editButton"
            variant="outlined"
            @click="startEditing"
          >
            <i class="mdi mdi-pencil-outline" aria-hidden="true" />
            Edit values
          </UiButton>
        </div>
      </template>
      <template #cell-date="{ row }">
        <span class="inline-edit__time">{{ timeLabel(row) }}</span>
      </template>
      <template #cell-value="{ row }">
        <CellEditInput
          v-if="handle.state.editing === cellId(row.id, 'value')"
          class="ui-table__input ui-table__input--numeric"
          inputmode="decimal"
          :aria-label="`Value at ${timeLabel(row)}`"
        />
        <span
          v-else
          class="inline-edit__display inline-edit__display--numeric"
          :class="{ 'inline-edit__display--changed': isChanged(row, 'value') }"
          @dblclick="handle.api.edit.dblclick($event, cellId(row.id, 'value'))"
        >
          <svg
            v-if="isChanged(row, 'value')"
            class="inline-edit__changed"
            viewBox="0 0 6 6"
            role="img"
            aria-label="Unsaved change"
          >
            <circle cx="3" cy="3" r="3" />
          </svg>
          {{ formatValue(current(row).value) }}
        </span>
      </template>
      <template #cell-flag="{ row }">
        <select
          v-if="editing"
          class="ui-table__input"
          :class="{ 'ui-table__input--modified': isChanged(row, 'flag') }"
          :aria-label="`Flag at ${timeLabel(row)}`"
          :value="current(row).flag"
          tabindex="-1"
          @change="setFlag(row, $event)"
          @keydown.esc.stop="focusCell(row.id, 'flag', false)"
        >
          <option v-for="flag in flags" :key="flag" :value="flag">
            {{ flag }}
          </option>
        </select>
        <span v-else class="inline-edit__display">{{ row.flag }}</span>
      </template>
      <template #cell-comment="{ row }">
        <CellEditInput
          v-if="handle.state.editing === cellId(row.id, 'comment')"
          class="ui-table__input"
          :aria-label="`Comment at ${timeLabel(row)}`"
        />
        <span
          v-else
          class="inline-edit__display"
          :class="{
            'inline-edit__display--changed': isChanged(row, 'comment'),
          }"
          @dblclick="
            handle.api.edit.dblclick($event, cellId(row.id, 'comment'))
          "
          >{{ current(row).comment }}</span
        >
      </template>
    </UiTable>
    <CellEditError
      v-if="handle.state.error"
      class="inline-edit__status inline-edit__status--error"
      >{{ handle.state.error }}</CellEditError
    >
    <output v-else class="inline-edit__status" aria-live="polite">{{
      status
    }}</output>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type ComponentPublicInstance } from 'vue'
import {
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table'
import { usePrimitive } from '@ui-sdk/vue/primitive'
import { sortableTableFeatures } from './features'
import UiTable from './UiTable.vue'
import UiButton from '../button/UiButton.vue'
import { CellEditError, CellEditInput, cellEdit } from './cellEdit'

withDefaults(
  defineProps<{
    theme?: 'light' | 'dark'
    density?: 'compact' | 'comfortable' | 'touch'
  }>(),
  { theme: 'light', density: 'compact' },
)

const flags = [
  'Reliable',
  'Doubtful',
  'Unreliable',
  'Persistent Unreliable',
  'Accumulation Reset',
] as const
type Flag = (typeof flags)[number]

interface Point {
  id: string
  date: Date
  value: number | null
  flag: Flag
  comment: string
}
type Field = 'value' | 'flag' | 'comment'
const fieldOrder: Field[] = ['value', 'flag', 'comment']

const start = Date.UTC(2026, 11, 21, 6)
const levels = [1.42, 1.45, 1.51, null, 1.63, 1.66, 1.62, 1.58]
const data = ref<Point[]>(
  levels.map((value, index) => {
    const date = new Date(start + index * 3_600_000)
    return {
      id: date.toISOString(),
      date,
      value,
      flag: value === null ? 'Unreliable' : 'Reliable',
      comment: '',
    }
  }),
)

const features = tableFeatures({
  ...sortableTableFeatures,
  rowSelectionFeature,
})
const editing = ref(false)
const table = useTable<typeof features, Point>({
  features,
  data,
  columns: [
    { accessorKey: 'date', header: 'Time', sortFn: 'datetime' },
    {
      accessorKey: 'value',
      header: 'Value (m)',
      enableSorting: false,
      meta: { ui: { numeric: true } },
    },
    { accessorKey: 'flag', header: 'Flag', enableSorting: false },
    { accessorKey: 'comment', header: 'Comment', enableSorting: false },
  ],
  getRowId: (row) => row.id,
  enableSorting: computed(() => !editing.value),
})

const tableRef = ref<ComponentPublicInstance | null>(null)
const editButton = ref<ComponentPublicInstance | null>(null)
const draft = ref<Record<string, Point>>({})
const status = ref('Select rows with the checkboxes, or edit values.')

const handle = usePrimitive(cellEdit, () => ({
  disabled: () => !editing.value,
  value: (id) => {
    const { row, field } = parseCellId(id)
    const point = draft.value[row]
    if (field !== 'value') return point.comment
    return point.value === null ? '' : String(point.value)
  },
  validate: (id, text) =>
    parseCellId(id).field === 'value' && parseValue(text) === undefined
      ? 'Enter a number, or leave it empty for a missing value.'
      : undefined,
  commit: (id, text) => {
    const { row, field } = parseCellId(id)
    const targets = rowsToEdit(row)
    for (const target of targets) {
      if (field === 'value') draft.value[target].value = parseValue(text)!
      else draft.value[target].comment = text.trim()
    }
    status.value =
      targets.length > 1
        ? `Set the ${field} of ${targets.length} selected rows.`
        : 'Draft updated. Saved values are unchanged.'
  },
  onSaveKey: (id, event) => {
    const { row, field } = parseCellId(id)
    if (event.key === 'Enter') moveRow(row, field, event.shiftKey ? -1 : 1)
    else moveField(row, field, event.shiftKey ? -1 : 1)
  },
}))

const changedCount = computed(
  () =>
    data.value.filter((row) =>
      fieldOrder.some((field) => isChanged(row, field)),
    ).length,
)

function cellId(rowId: string, field: Field) {
  return `${rowId}|${field}`
}

function parseCellId(id: string) {
  const [row, field] = id.split('|') as [string, Field]
  return { row, field }
}

function parseValue(text: string): number | null | undefined {
  const normalized = text.trim().replace(',', '.')
  if (normalized === '') return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : undefined
}

function formatValue(value: number | null) {
  return value === null ? '–' : value.toFixed(2)
}

function timeLabel(row: Point) {
  return row.date.toISOString().slice(0, 16).replace('T', ' ')
}

function current(row: Point) {
  return editing.value ? draft.value[row.id] : row
}

function isChanged(row: Point, field: Field) {
  return editing.value && draft.value[row.id][field] !== row[field]
}

function rowsToEdit(rowId: string) {
  const selected = table.getSelectedRowIds()
  return selected.length > 1 && selected.includes(rowId) ? selected : [rowId]
}

function setFlag(row: Point, event: Event) {
  const flag = (event.target as HTMLSelectElement).value as Flag
  const targets = rowsToEdit(row.id)
  for (const target of targets) draft.value[target].flag = flag
  if (targets.length > 1) {
    status.value = `Set the flag of ${targets.length} selected rows.`
  }
}

function tableElement() {
  return tableRef.value?.$el as HTMLElement | undefined
}

function focusCell(rowId: string, field: Field, control = true) {
  const cell = tableElement()?.querySelector<HTMLElement>(
    `tr[data-row-id="${CSS.escape(rowId)}"] td[data-column-id="${field}"]`,
  )
  const target =
    field === 'flag' && control
      ? cell?.querySelector<HTMLElement>('select')
      : cell
  target?.focus()
}

function moveRow(rowId: string, field: Field, offset: number) {
  const rows = table.getRowModel().rows
  const index = rows.findIndex((row) => row.id === rowId)
  const next = rows[index + offset] ?? rows[index]
  focusCell(next.id, field)
}

function moveField(rowId: string, field: Field, offset: number) {
  const next = fieldOrder[fieldOrder.indexOf(field) + offset]
  if (next) focusCell(rowId, next)
  else moveRow(rowId, offset > 0 ? 'value' : 'comment', offset)
}

function onRowKeydown(row: Point, event: KeyboardEvent) {
  const cell = event.target as HTMLElement
  if (!editing.value || cell.tagName !== 'TD') return
  const field = cell.dataset.columnId
  if (field === 'flag' && ['Enter', 'F2'].includes(event.key)) {
    event.preventDefault()
    focusCell(row.id, 'flag')
  } else if (
    (field === 'value' || field === 'comment') &&
    handle.api.edit.keydown(event, cellId(row.id, field))
  ) {
    event.preventDefault()
  }
}

async function startEditing() {
  draft.value = Object.fromEntries(
    data.value.map((row) => [row.id, { ...row }]),
  )
  editing.value = true
  status.value = 'Editing a draft. Saved values are unchanged.'
  await nextTick()
  focusCell(table.getRowModel().rows[0].id, 'value')
}

async function stopEditing(message: string) {
  handle.api.edit.cancel()
  editing.value = false
  draft.value = {}
  status.value = message
  await nextTick()
  ;(editButton.value?.$el as HTMLElement | undefined)?.focus()
}

function discard() {
  void stopEditing('Draft discarded. Saved values are unchanged.')
}

function save() {
  const count = changedCount.value
  data.value = data.value.map((row) => ({ ...draft.value[row.id] }))
  void stopEditing(`${count} ${count === 1 ? 'row' : 'rows'} saved.`)
}
</script>

<style scoped>
.inline-edit {
  max-width: 1000px;
  min-height: 340px;
  padding: 24px;
  background: var(--ui-background);
  color: var(--ui-on-surface);
  font-size: var(--ui-font-size);
}

.inline-edit__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.inline-edit__time {
  font-variant-numeric: tabular-nums;
}

.inline-edit__display {
  position: relative;
  display: block;
  min-height: 1.25em;
  padding: 0 8px;
  border: var(--ui-border-width) solid transparent;
}

.inline-edit__display--numeric {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.inline-edit__display--changed {
  font-weight: 600;
}

.inline-edit__changed {
  display: inline-block;
  margin-inline-end: 6px;
  vertical-align: middle;
  width: 5px;
  height: 5px;
  fill: var(--ui-primary);
}

.inline-edit__status {
  display: block;
  margin: 10px 2px 0;
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.inline-edit__status--error {
  color: var(--ui-error);
}
</style>
