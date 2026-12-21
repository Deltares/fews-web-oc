<template>
  <template v-if="control.visible">
    <UiTextarea
      v-if="options.multi"
      :model-value="value"
      :label="label"
      :name="name"
      :hint="hint"
      :errors="errors"
      :disabled="disabled"
      :readonly="readonly"
      auto-resize
      :rows="2"
      data-name="jsonforms-string"
      @update:model-value="onChange"
    />
    <UiTextField
      v-else
      :model-value="value"
      :label="label"
      :name="name"
      :hint="hint"
      :errors="errors"
      :disabled="disabled"
      :readonly="readonly"
      :maxlength="maxLength"
      data-name="jsonforms-string"
      @update:model-value="onChange"
    />
  </template>
</template>

<script setup lang="ts">
/**
 * A string, in a text field, or a textarea with `options.multi`. An empty
 * text clears the property.
 */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import UiTextField from '../../field/UiTextField.vue'
import UiTextarea from '../../field/UiTextarea.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { options, label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const value = computed(() =>
  control.value.data === undefined || control.value.data === null
    ? ''
    : String(control.value.data),
)
const maxLength = computed(() =>
  options.value.restrict ? control.value.schema.maxLength : undefined,
)

function onChange(text: string) {
  handleChange(control.value.path, text === '' ? undefined : text)
}
</script>
