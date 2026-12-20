<template>
  <template v-if="control.visible">
    <UiSwitch
      v-if="options.toggle"
      :model-value="checked"
      :label="label"
      :name="name"
      :hint="hint"
      :errors="errors"
      :disabled="disabled"
      :readonly="readonly"
      data-name="jsonforms-boolean"
      @update:model-value="onChange"
    />
    <UiCheckbox
      v-else
      :model-value="checked"
      :label="label"
      :name="name"
      :hint="hint"
      :errors="errors"
      :disabled="disabled"
      :readonly="readonly"
      data-name="jsonforms-boolean"
      @update:model-value="onChange"
    />
  </template>
</template>

<script setup lang="ts">
/** A boolean in a checkbox, or a switch with `options.toggle` */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import UiCheckbox from '../../field/UiCheckbox.vue'
import UiSwitch from '../../field/UiSwitch.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { options, label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const checked = computed(() => control.value.data === true)

function onChange(value: boolean | 'indeterminate') {
  handleChange(control.value.path, value === true)
}
</script>
