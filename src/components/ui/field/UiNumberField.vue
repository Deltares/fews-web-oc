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
    <NumberInput
      v-model:value="model"
      :min="min"
      :max="max"
      :step="step"
      :large-step="largeStep"
      :small-step="smallStep"
      :format="format"
      :locale="locale"
      :wheel="wheel"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
    >
      <NumberInputGroup :class="fieldControlBoxClasses">
        <slot name="prefix">
          <UiIcon
            v-if="prependIcon"
            :name="prependIcon"
            size="sm"
            color="muted"
            class="tw:shrink-0"
          />
        </slot>
        <NumberInputDecrement
          v-if="!hideControls"
          :aria-label="decrementLabel"
          :class="fieldStepButtonClasses"
        >
          <UiIcon name="mdi-minus" size="sm" />
        </NumberInputDecrement>
        <NumberInputControl
          v-bind="inputAttrs"
          :class="fieldInputClasses"
          @blur="onBlur"
        />
        <NumberInputIncrement
          v-if="!hideControls"
          :aria-label="incrementLabel"
          :class="fieldStepButtonClasses"
        >
          <UiIcon name="mdi-plus" size="sm" />
        </NumberInputIncrement>
        <slot name="suffix">
          <UiIcon
            v-if="appendIcon"
            :name="appendIcon"
            size="sm"
            color="muted"
            class="tw:shrink-0"
          />
        </slot>
      </NumberInputGroup>
    </NumberInput>
  </UiField>
</template>

<script setup lang="ts">
import { computed, useAttrs, type StyleValue } from 'vue'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/vue/number-input'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldControlBoxClasses,
  fieldInputClasses,
  fieldStepButtonClasses,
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
    rules?: ValidationRule<number | null>[]
    validateOn?: ValidateOn
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    density?: UiFieldDensity
    min?: number
    max?: number
    step?: number
    largeStep?: number
    smallStep?: number
    format?: Intl.NumberFormatOptions
    locale?: string
    wheel?: boolean
    hideControls?: boolean
    decrementLabel?: string
    incrementLabel?: string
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
    required: false,
    density: undefined,
    min: undefined,
    max: undefined,
    step: undefined,
    largeStep: undefined,
    smallStep: undefined,
    format: undefined,
    locale: undefined,
    wheel: false,
    hideControls: false,
    decrementLabel: 'Decrease',
    incrementLabel: 'Increase',
    prependIcon: undefined,
    appendIcon: undefined,
  },
)

const model = defineModel<number | null>({ default: null })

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
    model.value = null
  },
})

defineExpose({ validate, resetValidation })
</script>
