<template>
  <UiField
    :label="label"
    :name="name"
    :hint="hint"
    :errors="resolvedErrors"
    :disabled="disabled"
    :density="density"
    :class="rootClass"
    :style="rootStyle"
  >
    <InputGroup data-name="ui-text-field" :class="fieldControlBoxClasses">
      <slot name="prefix">
        <UiIcon
          v-if="prependIcon"
          :name="prependIcon"
          size="sm"
          color="muted"
          class="tw:shrink-0"
        />
      </slot>
      <FieldInput
        v-bind="inputAttrs"
        v-model="model"
        :read-only="readonly"
        :class="fieldInputClasses"
        @blur="onBlur"
      />
      <slot name="suffix">
        <UiIcon
          v-if="appendIcon"
          :name="appendIcon"
          size="sm"
          color="muted"
          class="tw:shrink-0"
        />
      </slot>
      <InputClear
        v-if="clearable || clearLabel"
        :aria-label="clearLabel ?? t('common.clear')"
        :class="fieldClearClasses"
      >
        <UiIcon name="mdi-close" size="sm" />
      </InputClear>
    </InputGroup>
  </UiField>
</template>

<script setup lang="ts">
/**
 * A text input in a field, in place of v-text-field. Attributes like `type`
 * and `placeholder` go to the input. Icons or the `prefix` and `suffix` slots
 * frame the input; `clearable` adds a clear button.
 */
import { computed, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
import { Input as FieldInput, InputClear, InputGroup } from '@ui-sdk/vue/input'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  fieldInputClasses,
  type UiFieldDensity,
} from './classes'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from './validation'
import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<string>[]
    validateOn?: ValidateOn
    disabled?: boolean
    readonly?: boolean
    density?: UiFieldDensity
    clearable?: boolean
    /** Implies `clearable` */
    clearLabel?: string
    prependIcon?: string
    appendIcon?: string
  }>(),
  {
    label: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    disabled: false,
    readonly: false,
    density: undefined,
    clearable: false,
    clearLabel: undefined,
    prependIcon: undefined,
    appendIcon: undefined,
  },
)

const model = defineModel<string>({ default: '' })

const { t } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const {
  errors: resolvedErrors,
  validate,
  resetValidation,
  onBlur,
} = useFieldValidation({
  value: () => model.value,
  rules: () => props.rules,
  externalErrors: () => props.errors,
  validateOn: () => props.validateOn,
  onReset: () => {
    model.value = ''
  },
})

defineExpose({ validate, resetValidation })
</script>
