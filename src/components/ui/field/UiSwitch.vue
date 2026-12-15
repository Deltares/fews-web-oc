<template>
  <Field
    :name="name"
    :disabled="disabled"
    :invalid="resolvedErrors.length ? true : undefined"
    :data-density="density"
    data-name="ui-switch"
    :class="[fieldRootClasses, rootClass]"
    :style="rootStyle"
  >
    <div class="tw:flex tw:items-center tw:gap-(--ui-control-gap)">
      <Switch
        v-bind="controlAttrs"
        v-model:checked="model"
        :disabled="disabled"
        :read-only="readonly"
        :required="required"
        :class="switchClasses"
        @blur="onBlur"
      >
        <SwitchThumb :class="thumbClasses" />
      </Switch>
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@ui-sdk/vue/field'
import { Switch, SwitchThumb } from '@ui-sdk/vue/switch'
import { focusRingClasses, touchTargetClasses } from '../button/variants'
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
    rules?: ValidationRule<boolean>[]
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

const model = defineModel<boolean>({ default: false })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)
const controlAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const switchClasses = [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:h-6 tw:w-10 tw:p-0.5',
  'tw:rounded-full tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:cursor-pointer tw:transition-colors',
  'tw:data-checked:border-(--ui-brand) tw:data-checked:bg-(--ui-brand)',
  'tw:aria-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

const thumbClasses = [
  'tw:block tw:size-4 tw:rounded-full tw:bg-(--ui-muted) tw:transition-transform',
  'tw:data-checked:translate-x-4 tw:data-checked:bg-(--ui-brand-contrast)',
  'tw:motion-reduce:transition-none',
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
