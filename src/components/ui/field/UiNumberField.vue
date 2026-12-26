<template>
  <UiField
    :label="label"
    :name="name"
    :hint="hint"
    :errors="shownErrors"
    :disabled="disabled"
    :density="density"
    :class="rootClass"
    :style="rootStyle"
  >
    <NumberInput
      :value="steppedValue"
      data-name="ui-number-field"
      :min="min"
      :max="max"
      :step="step"
      :large-step="largeStep"
      :small-step="smallStep"
      :format="format"
      :locale="locale ?? appLocale"
      :wheel="wheel"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
      @value-change="onStep"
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
          :aria-label="decrementLabel ?? t('common.decrease')"
          :class="fieldStepButtonClasses"
        >
          <UiIcon name="mdi-minus" size="sm" />
        </NumberInputDecrement>
        <!--
          ui-sdk drops the characters it does not know from typed text and
          rounds the number to the step. So the field reads the text itself.
          ui-sdk writes its own text to the input whenever its state changes:
          it gets every typed text, to have nothing else to write, and does
          not hear of the end of an edit while the typed text stays.
          Vue can update between two listeners of an event, so the field takes
          the text before ui-sdk has the event, and the value after it.
        -->
        <span
          class="tw:contents"
          @beforeinput.capture.stop
          @input.capture="takeText"
          @input="takeValue"
          @keydown.capture="onKeydown"
          @focusout.capture="keepTypedText"
        >
          <NumberInputControl
            v-bind="inputAttrs"
            :class="fieldInputClasses"
            @blur="onLeave"
          >
            <template #render="{ props: controlProps }">
              <!-- A native input; its id and label are in the props of ui-sdk -->
              <component
                :is="'input'"
                ref="inputRef"
                v-bind="controlProps"
                :value="shownText"
              />
            </template>
          </NumberInputControl>
        </span>
        <NumberInputIncrement
          v-if="!hideControls"
          :aria-label="incrementLabel ?? t('common.increase')"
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
/**
 * A number input in a field, in place of v-number-input. It formats and
 * parses in the app locale, steps with the arrow keys, Page Up and Page Down
 * and the buttons, and keeps the value between `min` and `max`.
 *
 * Text that is not completely a number in the way the field writes it (see
 * numberText.ts) stays in the field with an error, and the value goes back to
 * what it was. A typed number is not rounded to the step.
 */
import { computed, nextTick, ref, useAttrs, watch, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
  type NumberInputValueChangeReason,
} from '@ui-sdk/vue/number-input'
import type { ChangeDetails } from '@ui-sdk/core'
import { parseNumber } from '@ui-sdk/core/number'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldControlBoxClasses,
  fieldInputClasses,
  fieldStepButtonClasses,
  type UiFieldDensity,
} from './classes'
import { createNumberTextFormat } from './numberText'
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
    /** Formats and parses the number; the app locale by default */
    locale?: string
    /**
     * For a caller that checks the value itself, e.g. input of a model run:
     * a typed number out of range is passed on, not moved to the limit, and
     * text that is not a number gives NaN.
     */
    asTyped?: boolean
    /** Step with the mouse wheel while focused */
    wheel?: boolean
    /** Without the decrease and increase buttons */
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
    asTyped: false,
    wheel: false,
    hideControls: false,
    decrementLabel: undefined,
    incrementLabel: undefined,
    prependIcon: undefined,
    appendIcon: undefined,
  },
)

const model = defineModel<number | null>({ default: null })

const { t, locale: appLocale } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const textFormat = computed(() =>
  createNumberTextFormat(props.locale ?? appLocale.value, props.format),
)

/** The text while it is edited, or null when the field shows the value */
const typed = ref<string | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
/** The value ui-sdk has during an edit */
const editedValue = ref<number | null>(null)
/** Leaving the field shows the error, not every step towards a number */
const isErrorShown = ref(false)
let valueBeforeEdit: number | null = null
let lastEmitted: number | null = null

const shownValue = computed(() =>
  Number.isFinite(model.value) ? model.value : null,
)
const steppedValue = computed(() =>
  typed.value === null ? shownValue.value : editedValue.value,
)
const shownText = computed(
  () =>
    typed.value ??
    (shownValue.value === null ? '' : textFormat.value.write(shownValue.value)),
)
const isUnreadable = computed(
  () =>
    typed.value !== null &&
    textFormat.value.read(typed.value).kind === 'invalid',
)
const unreadableError = computed(() => {
  const input = textFormat.value.read(typed.value ?? '')
  if (input.kind === 'invalid' && input.hasTooManyDigits) {
    return t('ui.numberField.tooManyDigits')
  }
  const { wholeNumbers, write } = textFormat.value
  return wholeNumbers
    ? t('ui.numberField.notWholeNumber', { example: write(1234) })
    : t('ui.numberField.notNumber', { example: write(1234.5) })
})

function setValue(value: number | null) {
  lastEmitted = value
  if (!Object.is(value, model.value)) model.value = value
}

function toRange(value: number): number {
  return Math.max(
    props.min ?? -Infinity,
    Math.min(props.max ?? Infinity, value),
  )
}

/** Ends an edit; ui-sdk replaces the typed text when it leaves the input */
function showValue() {
  if (typed.value === null) return
  typed.value = null
  void nextTick(() => {
    if (typed.value === null) {
      inputRef.value?.dispatchEvent(new FocusEvent('focusout'))
    }
  })
}

function keepTypedText(event: Event) {
  if (typed.value !== null) event.stopPropagation()
}

/**
 * Gives ui-sdk the value of the text, for its steps and buttons. With a value
 * that it reads differently from the text, it would replace the text.
 */
function setEditedValue(text: string, value: number | null) {
  const locale = props.locale ?? appLocale.value
  if (value === null || parseNumber(text, locale, props.format) === value) {
    editedValue.value = value
  }
}

function takeText(event: Event) {
  if (typed.value === null) {
    valueBeforeEdit = model.value
    editedValue.value = shownValue.value
  }
  typed.value = (event.target as HTMLInputElement).value
}

function takeValue() {
  if (typed.value === null) return
  const input = textFormat.value.read(typed.value)
  if (input.kind !== 'invalid') {
    isErrorShown.value = false
    setEditedValue(typed.value, input.kind === 'number' ? input.value : null)
  }
  if (input.kind === 'empty') setValue(null)
  else if (input.kind === 'invalid') {
    if (props.asTyped) setValue(Number.NaN)
  } else if (props.asTyped || toRange(input.value) === input.value) {
    setValue(input.value)
  }
}

function commit() {
  if (typed.value === null) return
  const { read, write } = textFormat.value
  const input = read(typed.value)
  if (input.kind === 'invalid') {
    isErrorShown.value = true
    setValue(props.asTyped ? Number.NaN : valueBeforeEdit)
    return
  }
  if (input.kind === 'empty') {
    setValue(null)
    showValue()
    return
  }
  const value = props.asTyped ? input.value : toRange(input.value)
  setValue(value)
  valueBeforeEdit = value

  // The format can have fewer decimals than were typed: keep those in sight
  const written = read(write(value))
  const isWritten = written.kind === 'number' && written.value === value
  if (isWritten || input.value !== value) showValue()
}

/**
 * Without a value to step from, a step shows the error of the text, or takes
 * a number out of range to the limit.
 */
function canStepFromText(): boolean {
  if (typed.value === null) return true
  const input = textFormat.value.read(typed.value)
  if (input.kind !== 'number') return input.kind === 'empty'
  return props.asTyped || toRange(input.value) === input.value
}

const stepKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'])

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    if (!event.isComposing) commit()
    keepTypedText(event)
  }
  // At a limit ui-sdk has no step to report
  if (stepKeys.has(event.key) && !canStepFromText()) {
    event.preventDefault()
    event.stopPropagation()
    commit()
  }
}

function onStep(
  value: number | null,
  details: ChangeDetails<NumberInputValueChangeReason>,
) {
  if (details.reason === 'input-change' || details.reason === 'input-commit') {
    details.cancel()
    return
  }
  if (details.reason === 'reset' || details.reason === 'restore') {
    typed.value = null
    setValue(value)
    return
  }
  if (!canStepFromText()) {
    details.cancel()
    commit()
    return
  }
  typed.value = null
  setValue(value)
}

function onLeave() {
  commit()
  onBlur()
}

watch(model, (value) => {
  if (!Object.is(value, lastEmitted)) showValue()
})
// The same text can be another number in another language
watch(
  () => props.locale ?? appLocale.value,
  () => showValue(),
)
watch(typed, (text) => {
  if (text === null) isErrorShown.value = false
})

const {
  errors: resolvedErrors,
  validate,
  resetValidation,
  onBlur,
} = useFieldValidation({
  value: () => model.value,
  rules: () => (isUnreadable.value ? undefined : props.rules),
  externalErrors: () =>
    isUnreadable.value ? [unreadableError.value] : props.errors,
  validateOn: () => props.validateOn,
  onReset: () => {
    showValue()
    model.value = null
  },
})

const shownErrors = computed(() => {
  if (!isUnreadable.value) return resolvedErrors.value
  return isErrorShown.value ? [unreadableError.value] : []
})

defineExpose({ validate, resetValidation })
</script>
