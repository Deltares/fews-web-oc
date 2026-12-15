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
    <div class="tw:relative">
      <FieldTextarea
        v-bind="textareaAttrs"
        v-model:value="model"
        :auto-resize="autoResize"
        :read-only="readonly"
        :rows="rows"
        :class="[textareaClasses, showClear && 'tw:pe-8']"
        @blur="onBlur"
      />
      <button
        v-if="showClear"
        type="button"
        :aria-label="clearLabel ?? 'Clear'"
        :class="clearButtonClasses"
        @click="clear"
      >
        <UiIcon name="mdi-close" size="sm" />
      </button>
    </div>
  </UiField>
</template>

<script setup lang="ts">
import { computed, useAttrs, type StyleValue } from 'vue'
import { Textarea as FieldTextarea } from '@ui-sdk/vue/textarea'
import { focusRingClasses } from '../button/variants'
import UiIcon from '../icon/UiIcon.vue'
import { fieldClearBaseClasses, type UiFieldDensity } from './classes'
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
    autoResize?: boolean
    rows?: number
    clearable?: boolean
    clearLabel?: string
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
    autoResize: false,
    rows: 3,
    clearable: false,
    clearLabel: undefined,
  },
)

const model = defineModel<string>({ default: '' })

const showClear = computed(
  () =>
    (props.clearable || Boolean(props.clearLabel)) &&
    !props.disabled &&
    !props.readonly &&
    model.value.length > 0,
)

function clear() {
  model.value = ''
}

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)
const textareaAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const textareaClasses = [
  'tw:block tw:w-full tw:min-w-0 tw:min-h-11 tw:px-(--ui-control-px) tw:py-2',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size) tw:font-sans',
  'tw:placeholder:text-(--ui-muted) tw:resize-y',
  'tw:disabled:opacity-50 tw:disabled:cursor-not-allowed',
  'tw:aria-invalid:border-(--ui-error)',
  focusRingClasses(),
].join(' ')

const clearButtonClasses = `tw:absolute tw:end-2 tw:top-2 ${fieldClearBaseClasses}`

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
