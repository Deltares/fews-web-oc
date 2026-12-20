<template>
  <UiDateInput
    v-if="control.visible"
    :model-value="value"
    :label="label"
    :name="name"
    :hint="hint"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :required="control.required"
    :clearable="!control.required"
    data-name="jsonforms-date"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
/** A date (`format: date`, `YYYY-MM-DD`) in a date input */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import UiDateInput from '../../date-time/UiDateInput.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const value = computed(() =>
  typeof control.value.data === 'string'
    ? control.value.data.slice(0, 10)
    : null,
)

function onChange(date: string | null) {
  handleChange(control.value.path, date ?? undefined)
}
</script>
