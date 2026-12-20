<template>
  <UiSelect
    :model-value="selection"
    :items="items"
    :label="label"
    :name="name"
    :hint="hint"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :required="required"
    :clearable="!required"
    :multiple="multiple"
    :chips="multiple"
    :searchable="items.length > 10"
    data-name="jsonforms-enum"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
/**
 * The select of the enum controls. Values of any type are shown as strings
 * and emitted with their original type.
 */
import { computed } from 'vue'
import UiSelect from '../../select/UiSelect.vue'
import type { UiSelectValue } from '../../select/UiSelect.vue'
import {
  enumItems,
  enumSelection,
  enumValue,
  type EnumOption,
} from '../control'

const props = withDefaults(
  defineProps<{
    options?: EnumOption[]
    data: unknown
    label?: string
    name?: string
    hint?: string
    errors?: string[]
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    multiple?: boolean
  }>(),
  {
    options: () => [],
    label: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    disabled: false,
    readonly: false,
    required: false,
    multiple: false,
  },
)

const emit = defineEmits<{ change: [value: unknown] }>()

const items = computed(() => enumItems(props.options))
const selection = computed<UiSelectValue>(() => {
  if (!props.multiple) return enumSelection(props.data)
  return Array.isArray(props.data)
    ? props.data.map((value) => String(value))
    : []
})

function onChange(value: UiSelectValue) {
  if (Array.isArray(value)) {
    const values = value.map((entry) => enumValue(props.options, entry))
    emit('change', values.length ? values : undefined)
  } else {
    emit('change', enumValue(props.options, value))
  }
}
</script>
