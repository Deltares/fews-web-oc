<template>
  <UiTextField
    v-model="dateString"
    type="datetime-local"
    :min="minString"
    :max="maxString"
    :label="label"
    :hint="hint"
    :errors="errorMessages"
    class="datetime-field"
    @change="updateModelValue()"
  >
    <template v-if="$slots['append-inner']" #suffix>
      <slot name="append-inner" />
    </template>
  </UiTextField>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import {
  fromDisplayDateTimeInputValue,
  getDisplayTimeZone,
  toDisplayDateTimeInputValue,
} from '@/lib/date/timeZone'

interface Props {
  label: string
  messages?: string[]
  errorMessages?: string[]
  min?: Date
  max?: Date
}

const props = defineProps<Props>()

defineSlots<{
  /** Controls at the end of the field, e.g. buttons to step the time */
  'append-inner'?(): unknown
}>()

const modelValue = defineModel<Date>({ required: true })

// An invalid date is an empty field
const toInputValue = (date: Date) =>
  Number.isNaN(date.getTime()) ? '' : toDisplayDateTimeInputValue(date)
const dateString = ref(toInputValue(modelValue.value))
const minString = computed<string | undefined>(() =>
  props.min ? toDisplayDateTimeInputValue(props.min) : undefined,
)
const maxString = computed<string | undefined>(() =>
  props.max ? toDisplayDateTimeInputValue(props.max) : undefined,
)
const hint = computed<string | undefined>(() =>
  props.messages?.length ? props.messages.join(' ') : undefined,
)

watch(
  [modelValue, getDisplayTimeZone],
  ([newValue]) => {
    dateString.value = toInputValue(newValue)
  },
  { immediate: true },
)

function updateModelValue() {
  modelValue.value = fromDisplayDateTimeInputValue(dateString.value)
}
</script>
