<template>
  <div
    ref="field"
    class="datetime-field"
    @keydown.enter="commit"
    @focusout="onFocusout"
  >
    <UiDateTimePicker
      :model-value="draft"
      :label="label"
      :hour-cycle="24"
      show-time-zone
      @update:model-value="onUpdate"
    >
      <template v-if="$slots['append-inner']" #append>
        <slot name="append-inner" />
      </template>
    </UiDateTimePicker>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import { UiDateTimePicker } from '@/components/ui/date-time'

/** A choice in the calendar can have several steps: the date and the time */
const CHOICE_PAUSE_MS = 600
const MINUTE = 60_000

defineProps<{ label: string }>()

defineSlots<{
  /** Controls at the end of the field, e.g. buttons to step the time */
  'append-inner'?(): unknown
}>()

/**
 * An invalid date is an empty field. It does not change while the user types,
 * but with Enter or when the focus leaves the field.
 */
const modelValue = defineModel<Date>({ required: true })

const toDraft = (date: Date) => (Number.isNaN(date.getTime()) ? null : date)
const typed = shallowRef<Date | null>()
const isTyped = ref(false)
const draft = computed(() =>
  isTyped.value ? (typed.value ?? null) : toDraft(modelValue.value),
)

const field = useTemplateRef('field')
/** Not the buttons in the field, nor the calendar, which is in a popup */
const isInText = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && !!field.value?.contains(target)

const { start: commitLater, stop } = useTimeoutFn(commit, CHOICE_PAUSE_MS, {
  immediate: false,
})

function onUpdate(date: Date | null) {
  // The field has no seconds, but the calendar keeps those of the value
  typed.value = date && new Date(Math.floor(date.getTime() / MINUTE) * MINUTE)
  isTyped.value = true
  if (!isInText(document.activeElement)) commitLater()
}

function onFocusout(event: FocusEvent) {
  if (!isInText(event.relatedTarget)) commit()
}

function commit() {
  stop()
  if (!isTyped.value) return
  modelValue.value = typed.value ?? new Date(Number.NaN)
  isTyped.value = false
}
</script>
