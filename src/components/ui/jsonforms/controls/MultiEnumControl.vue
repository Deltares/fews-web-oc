<template>
  <EnumSelect
    v-if="control.visible"
    multiple
    :options="control.options"
    :data="control.data"
    :label="label"
    :name="name"
    :hint="hint"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :required="control.required"
    @change="onChange"
  />
</template>

<script setup lang="ts">
/**
 * An array of unique values from an enum (`items.enum` or `items.oneOf`), in
 * a select with multiple selection.
 */
import { Actions, type ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useDispatch,
  useJsonFormsMultiEnumControl,
  type ControlProps,
} from '@jsonforms/vue'
import { useControlField } from '../control'
import EnumSelect from './EnumSelect.vue'

const props = defineProps(rendererProps<ControlElement>())

const { control } = useJsonFormsMultiEnumControl(props as ControlProps)
const { label, hint, errors, disabled, readonly, name } =
  useControlField(control)
const dispatch = useDispatch()

function onChange(values: unknown) {
  dispatch(Actions.update(control.value.path, () => values))
}
</script>
