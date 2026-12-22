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
    <div data-name="ui-textarea" class="tw:relative">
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
        :aria-label="clearLabel ?? t('common.clear')"
        :class="textareaClearClasses"
        @click="clear"
      >
        <UiIcon name="mdi-close" size="sm" />
      </button>
    </div>
  </UiField>
</template>

<script setup lang="ts">
/**
 * A multi-line text input in a field, in place of v-textarea. `autoResize`
 * grows it with its text; `clearable` adds a clear button while it has text.
 */
import { computed, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
import { Textarea as FieldTextarea } from '@ui-sdk/vue/textarea'
import UiIcon from '../icon/UiIcon.vue'
import {
  textareaClasses,
  textareaClearClasses,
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
    /** Grow with the text instead of scrolling */
    autoResize?: boolean
    rows?: number
    clearable?: boolean
    /** Implies `clearable` */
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

const { t } = useUiI18n()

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
