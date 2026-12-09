<template>
  <section
    data-testid="ui-frame"
    :data-theme="theme"
    :data-density="density"
    class="table-workspace"
  >
    <UiTable
      :table="table"
      selectable
      sticky-first-column
      aria-label="Station observations"
    >
      <template #toolbar>
        <div class="table-workspace__heading">
          <div class="table-workspace__title">
            Station observations
            <span
              class="table-workspace__badge"
              :aria-hidden="!editing"
              :style="{ visibility: editing ? 'visible' : 'hidden' }"
              >Editing</span
            >
          </div>
          <p>Review measurements. Save explicitly to apply your edits.</p>
        </div>
        <div ref="actions" class="table-workspace__actions">
          <div
            class="table-workspace__action-group"
            :aria-hidden="!editing"
            :inert="!editing"
            :style="{ visibility: editing ? 'visible' : 'hidden' }"
          >
            <UiButton @click="discard">Discard</UiButton>
            <UiButton
              variant="filled"
              :disabled="changedCount === 0 || hasErrors"
              @click="save"
            >
              Save changes
            </UiButton>
          </div>
          <div
            class="table-workspace__action-group"
            :aria-hidden="editing"
            :inert="editing"
            :style="{ visibility: editing ? 'hidden' : 'visible' }"
          >
            <UiButton
              variant="outlined"
              data-action="edit-values"
              @click="startEditing()"
            >
              <i class="mdi mdi-pencil-outline" aria-hidden="true" />
              Edit values
            </UiButton>
          </div>
        </div>
      </template>
      <template #cell-name="{ row }">
        <span class="table-workspace__station">{{ row.name }}</span>
      </template>
      <template #cell-parameter="{ row }">
        <span class="table-workspace__parameter">{{ row.parameter }}</span>
      </template>
      <template #cell-value="{ row }">
        <div class="table-workspace__value">
          <span
            v-if="isChanged(row)"
            class="table-workspace__changed"
            role="img"
            aria-label="Unsaved change"
          />
          <input
            v-if="editing"
            :ref="(element) => setInput(row.id, element)"
            v-model="draft[row.id]"
            type="text"
            inputmode="decimal"
            class="table-workspace__input"
            :class="{ 'table-workspace__input--changed': isChanged(row) }"
            :aria-label="`${row.name} value`"
            :aria-invalid="!validValue(draft[row.id])"
            :aria-describedby="
              !validValue(draft[row.id]) ? `${row.id}-error` : undefined
            "
          />
          <button
            v-else
            type="button"
            class="table-workspace__read-value"
            :aria-label="`Edit value for ${row.name}`"
            @click="startEditing(row.id)"
          >
            {{ row.value }}
            <i class="mdi mdi-pencil-outline" aria-hidden="true" />
          </button>
          <i
            v-if="editing && !validValue(draft[row.id])"
            class="mdi mdi-alert-circle-outline table-workspace__invalid"
            aria-hidden="true"
          />
          <span
            v-if="editing && !validValue(draft[row.id])"
            :id="`${row.id}-error`"
            role="alert"
            class="tw:sr-only"
            >Enter a number</span
          >
        </div>
      </template>
      <template #cell-unit="{ row }">
        <span class="table-workspace__parameter">{{ row.unit }}</span>
      </template>
    </UiTable>
    <div v-if="editing && selectedCount > 1" class="table-workspace__batch">
      <div>
        <strong>{{ selectedCount }} rows selected</strong>
        <span>Set the same value for this selection.</span>
      </div>
      <label class="table-workspace__batch-field">
        <span class="tw:sr-only">Value for selected rows</span>
        <input
          v-model="batchValue"
          type="text"
          inputmode="decimal"
          placeholder="New value"
        />
      </label>
      <UiButton
        variant="outlined"
        :disabled="!validValue(batchValue)"
        @click="applyToSelection"
        >Apply to {{ selectedCount }} rows</UiButton
      >
    </div>
    <output
      class="table-workspace__status"
      :class="{ 'table-workspace__status--error': editing && hasErrors }"
      aria-live="polite"
    >
      {{
        editing && hasErrors
          ? 'Enter a valid number for each marked value. Your draft has not been saved.'
          : status
      }}
    </output>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type ComponentPublicInstance } from 'vue'
import {
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table'
import { sortableTableFeatures } from './features'
import UiTable from './UiTable.vue'
import UiButton from '../button/UiButton.vue'

withDefaults(
  defineProps<{
    theme?: 'light' | 'dark'
    density?: 'compact' | 'comfortable' | 'touch'
  }>(),
  { theme: 'light', density: 'compact' },
)

interface Observation {
  id: string
  name: string
  parameter: string
  value: number
  unit: string
}

const data = ref<Observation[]>([
  { id: 'a', name: 'Alphen', parameter: 'Water level', value: 1.42, unit: 'm' },
  { id: 'b', name: 'Delft', parameter: 'Discharge', value: 24.7, unit: 'm3/s' },
  { id: 'c', name: 'Gouda', parameter: 'Water level', value: 0.83, unit: 'm' },
  {
    id: 'd',
    name: 'Utrecht',
    parameter: 'Temperature',
    value: 18.2,
    unit: 'C',
  },
])
const features = tableFeatures({
  ...sortableTableFeatures,
  rowSelectionFeature,
})
const editing = ref(false)
const table = useTable<typeof features, Observation>({
  features,
  data,
  columns: [
    { accessorKey: 'name', header: 'Station' },
    { accessorKey: 'parameter', header: 'Parameter' },
    { accessorKey: 'value', header: 'Value', sortFn: 'basic' },
    { accessorKey: 'unit', header: 'Unit', enableSorting: false },
  ],
  getRowId: (row) => row.id,
  enableSorting: computed(() => !editing.value),
})
const draft = ref<Record<string, string>>({})
const batchValue = ref('')
const status = ref(
  'Select rows with the checkboxes, or choose a value to edit.',
)
const inputs = new Map<string, HTMLInputElement>()
const actions = ref<HTMLDivElement | null>(null)
const selectedCount = computed(() => table.getSelectedRowIds().length)
const changedCount = computed(() => data.value.filter(isChanged).length)
const hasErrors = computed(() =>
  data.value.some((row) => !validValue(draft.value[row.id])),
)

function validValue(value: string | undefined) {
  return (
    value !== undefined && value.trim() !== '' && Number.isFinite(Number(value))
  )
}

function isChanged(row: Observation) {
  return (
    editing.value &&
    validValue(draft.value[row.id]) &&
    Number(draft.value[row.id]) !== row.value
  )
}

function setInput(
  id: string,
  element: Element | ComponentPublicInstance | null,
) {
  if (element instanceof HTMLInputElement) inputs.set(id, element)
  else inputs.delete(id)
}

async function startEditing(rowId?: string) {
  draft.value = Object.fromEntries(
    data.value.map((row) => [row.id, String(row.value)]),
  )
  editing.value = true
  status.value = 'Editing a draft. Saved values are unchanged.'
  await nextTick()
  const input = inputs.get(rowId ?? data.value[0].id)
  input?.focus()
  input?.select()
}

function restoreToolbarFocus() {
  nextTick(() =>
    actions.value
      ?.querySelector<HTMLButtonElement>('[data-action="edit-values"]')
      ?.focus(),
  )
}

function discard() {
  editing.value = false
  draft.value = {}
  batchValue.value = ''
  status.value = 'Draft discarded. Saved values are unchanged.'
  restoreToolbarFocus()
}

function save() {
  if (hasErrors.value || changedCount.value === 0) return
  const count = changedCount.value
  data.value = data.value.map((row) => ({
    ...row,
    value: Number(draft.value[row.id]),
  }))
  editing.value = false
  draft.value = {}
  batchValue.value = ''
  status.value = `${count} ${count === 1 ? 'change' : 'changes'} saved.`
  restoreToolbarFocus()
}

function applyToSelection() {
  if (!validValue(batchValue.value)) return
  for (const row of table.getSelectedRowModel().rows) {
    draft.value[row.original.id] = batchValue.value
  }
  status.value = `Draft updated for ${selectedCount.value} selected rows.`
}
</script>

<style scoped>
.table-workspace {
  max-width: 1000px;
  min-height: 340px;
  padding: 24px;
  background: var(--ui-background);
  color: var(--ui-on-surface);
  font-size: var(--ui-font-size);
}

.table-workspace__title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.9375rem;
  font-weight: 600;
}

.table-workspace__heading p {
  margin: 4px 0 0;
  color: var(--ui-muted);
  font-size: 0.8125rem;
}

.table-workspace__badge {
  padding: 3px 7px;
  border-radius: var(--ui-radius-control);
  background: var(--ui-active);
  color: var(--ui-primary);
  font-size: 0.6875rem;
  font-weight: 500;
}

.table-workspace__action-group {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.table-workspace__actions {
  display: grid;
}

.table-workspace__action-group {
  grid-area: 1 / 1;
  justify-self: end;
}

.table-workspace__station {
  font-weight: 500;
}

.table-workspace__parameter {
  color: var(--ui-muted);
}

.table-workspace__read-value,
.table-workspace__input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: calc(var(--ui-control-height) - var(--ui-border-width));
  padding: 0 0 0 18px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.table-workspace__read-value {
  cursor: pointer;
}

.table-workspace__read-value .mdi {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ui-muted);
  opacity: 0;
}

.table-workspace__read-value:hover .mdi,
.table-workspace__read-value:focus-visible .mdi {
  opacity: 1;
}

.table-workspace__value {
  position: relative;
  width: 10ch;
  margin-left: auto;
}

.table-workspace__input--changed {
  font-weight: 500;
}

.table-workspace__changed {
  position: absolute;
  left: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--ui-primary);
}

.table-workspace__input[aria-invalid='true'] {
  box-shadow: inset 0 calc(-1 * var(--ui-border-width)) var(--ui-error);
}

.table-workspace__invalid {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ui-error);
}

.table-workspace__input:focus,
.table-workspace__read-value:focus-visible {
  outline: none;
  box-shadow: inset 0 calc(-1 * var(--ui-border-width)) var(--ui-ring);
}

.table-workspace__input[aria-invalid='true']:focus {
  box-shadow: inset 0 calc(-1 * var(--ui-border-width)) var(--ui-error);
}

.table-workspace__batch-field input:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: var(--ui-ring-offset);
}

.table-workspace__batch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
  padding: 12px 16px;
  border: var(--ui-border-width) solid
    color-mix(in srgb, var(--ui-primary) 24%, var(--ui-border));
  border-radius: var(--ui-radius-container);
  background: color-mix(in srgb, var(--ui-primary) 4%, var(--ui-surface));
}

.table-workspace__batch > div {
  display: grid;
  flex: 1;
  gap: 3px;
  font-size: 0.8125rem;
}

.table-workspace__batch > div span {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.table-workspace__batch-field input {
  box-sizing: border-box;
  width: 12ch;
  height: var(--ui-control-height);
  padding: 0 8px;
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius-control);
  background: var(--ui-surface);
  color: inherit;
  font: inherit;
}

.table-workspace__status {
  display: block;
  margin: 10px 2px 0;
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.table-workspace__status--error {
  color: var(--ui-error);
}

@media (hover: none) {
  .table-workspace__read-value .mdi {
    opacity: 1;
  }
}
</style>
