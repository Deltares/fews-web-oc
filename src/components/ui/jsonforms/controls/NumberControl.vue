<template>
  <UiNumberField
    v-if="control.visible"
    :model-value="value"
    :label="label"
    :name="name"
    :hint="hint"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :min="schema.minimum"
    :max="schema.maximum"
    :step="step"
    :format="format"
    as-typed
    data-name="jsonforms-number"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
/**
 * A number or integer in a number field. It keeps partially typed decimals
 * like `0.0` while typing (#888); integers are formatted without decimals.
 * The data is what was typed, also out of range, and NaN for text that is not
 * a number, so the validation of the form reports it.
 */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import { readValueInput } from '@/lib/input/valueInput'
import UiNumberField from '../../field/UiNumberField.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const schema = computed(() => control.value.schema)
const isInteger = computed(() => schema.value.type === 'integer')
const step = computed(
  () => schema.value.multipleOf ?? (isInteger.value ? 1 : undefined),
)
// Intl formats at most 3 decimals by default, which would round 0.0001.
// No grouping: form values (seconds, counts, ids) read and copy better as
// plain digits, like the previous Vuetify field showed them.
// A stored integer with decimals shows them, as its error is about those.
const format = computed<Intl.NumberFormatOptions>(() => ({
  maximumFractionDigits: isInteger.value && !hasDecimals(value.value) ? 0 : 20,
  useGrouping: false,
}))

const value = computed<number | null>(() => {
  const data = control.value.data
  if (typeof data === 'number') return data
  if (typeof data === 'string') {
    const input = readValueInput(data)
    return input.kind === 'number' ? input.value : null
  }
  return null
})

function hasDecimals(number: number | null) {
  return Number.isFinite(number) && !Number.isInteger(number)
}

function onChange(number: number | null) {
  handleChange(control.value.path, number ?? undefined)
}
</script>
