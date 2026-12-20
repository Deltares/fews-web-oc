<template>
  <EnumSelect
    v-if="control.visible"
    :options="control.options"
    :data="control.data"
    :label="label"
    :name="name"
    :hint="hint"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :required="control.required"
    @change="handleChange(control.path, $event)"
  />
</template>

<script setup lang="ts">
/** A value from a `oneOf` of `const`s with titles, in a select */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsOneOfEnumControl,
  type ControlProps,
} from '@jsonforms/vue'
import { useControlField } from '../control'
import EnumSelect from './EnumSelect.vue'

const props = defineProps(rendererProps<ControlElement>())

const { control, handleChange } = useJsonFormsOneOfEnumControl(
  props as ControlProps,
)
const { label, hint, errors, disabled, readonly, name } =
  useControlField(control)
</script>
