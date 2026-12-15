<template>
  <Field
    :name="name"
    :disabled="disabled"
    :invalid="resolvedErrors.length ? true : undefined"
    :data-density="density"
    data-name="ui-checkbox"
    :class="[fieldRootClasses, rootClass]"
    :style="rootStyle"
  >
    <div class="tw:flex tw:items-start tw:gap-(--ui-control-gap)">
      <Checkbox
        v-bind="controlAttrs"
        v-model:checked="model"
        :disabled="disabled"
        :read-only="readonly"
        :required="required"
        :class="checkboxClasses"
        @blur="onBlur"
      >
        <CheckboxIndicator
          v-slot="{ state }"
          class="tw:inline-flex tw:items-center tw:justify-center tw:text-(--ui-brand-contrast)"
        >
          <UiIcon
            :name="state.indeterminate ? 'mdi-minus' : 'mdi-check'"
            size="sm"
          />
        </CheckboxIndicator>
      </Checkbox>
      <div v-if="label || hint" class="tw:flex tw:flex-col tw:gap-0.5">
        <FieldLabel
          v-if="label"
          class="tw:cursor-pointer tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface) tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed"
        >
          {{ label }}
        </FieldLabel>
        <FieldDescription v-if="hint" :class="fieldHintClasses">
          {{ hint }}
        </FieldDescription>
      </div>
    </div>
    <template v-if="resolvedErrors.length">
      <FieldError
        v-for="error in resolvedErrors"
        :key="error"
        match
        :class="fieldErrorClasses"
      >
        {{ error }}
      </FieldError>
    </template>
    <FieldError v-else :class="fieldErrorClasses" />
  </Field>
</template>

<script setup lang="ts">
import { computed, useAttrs, type StyleValue } from 'vue'
import type { CheckedState } from '@ui-sdk/core/checkbox'
import { Checkbox, CheckboxIndicator } from '@ui-sdk/vue/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@ui-sdk/vue/field'
import { focusRingClasses, touchTargetClasses } from '../button/variants'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldErrorClasses,
  fieldHintClasses,
  fieldRootClasses,
  type UiFieldDensity,
} from './classes'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from './validation'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<CheckedState>[]
    validateOn?: ValidateOn
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    density?: UiFieldDensity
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
  },
)

const model = defineModel<CheckedState>({ default: false })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)
const controlAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const checkboxClasses = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:size-5 tw:p-0',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:cursor-pointer tw:transition-colors',
  'tw:data-checked:border-(--ui-brand) tw:data-checked:bg-(--ui-brand)',
  'tw:data-indeterminate:border-(--ui-brand) tw:data-indeterminate:bg-(--ui-brand)',
  'tw:aria-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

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
    model.value = false
  },
})

defineExpose({ validate, resetValidation })
</script>
