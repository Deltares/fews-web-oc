<template>
  <!-- The arrow keys change the date here, and do not go to another row -->
  <div
    ref="field"
    class="table-date-field"
    @keydown.enter="commit"
    @keydown.up.stop
    @keydown.down.stop
    @focusout="onFocusout"
  >
    <UiDateInput
      v-model="text"
      granularity="second"
      :hour-cycle="24"
      :readonly="readonly"
      aria-label="Date for new row"
    />
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { UiDateInput } from '@/components/ui/date-time'
import {
  fromDisplayDateTimeInputValue,
  getDisplayTimeZone,
  toDisplayDateTimeInputValue,
} from '@/lib/date/timeZone'

const props = defineProps<{
  date: Date
  readonly?: boolean
}>()

const emit = defineEmits<{
  /**
   * With Enter or when the focus leaves the field. An invalid date for one that
   * is not complete. The field shows `date` again unless that changes.
   */
  commit: [date: Date]
}>()

const toText = () => toDisplayDateTimeInputValue(props.date, true)
const text = ref<string | null>(toText())
const reset = () => (text.value = toText())
watch([() => props.date, getDisplayTimeZone], reset)

const field = useTemplateRef('field')
function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget
  if (!(next instanceof Node && field.value?.contains(next))) commit()
}

function commit() {
  if (text.value === toText()) return
  emit('commit', fromDisplayDateTimeInputValue(text.value ?? ''))
  void nextTick(reset)
}
</script>

<style scoped>
/* As high as the other fields in the row */
.table-date-field :deep([data-name='ui-date-input']) {
  min-height: calc(var(--ui-control-height) - 2 * var(--ui-border-width) - 4px);
  border-color: var(--ui-table-editor-border);
  background: var(--ui-table-editor-bg);
}
</style>
