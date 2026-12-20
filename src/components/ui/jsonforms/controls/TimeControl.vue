<template>
  <UiTimeInput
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
    :granularity="withSeconds ? 'second' : 'minute'"
    data-name="jsonforms-time"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
/**
 * A time (`format: time`) in a time input. It is saved as `HH:mm:ss`, like
 * JSON schema times; `options.seconds` shows the seconds.
 */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import UiTimeInput from '../../date-time/UiTimeInput.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { options, label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const withSeconds = computed(() => options.value.seconds === true)

const value = computed(() => {
  const data = control.value.data
  if (typeof data !== 'string') return null
  return data.slice(0, withSeconds.value ? 8 : 5)
})

function onChange(time: string | null) {
  if (time === null) {
    handleChange(control.value.path, undefined)
    return
  }
  handleChange(control.value.path, time.length === 5 ? `${time}:00` : time)
}
</script>
