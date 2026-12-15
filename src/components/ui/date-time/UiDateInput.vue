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
    <div
      :class="fieldControlBoxClasses"
      :data-disabled="disabled ? '' : undefined"
    >
      <slot name="prepend" />
      <input
        v-if="useNative"
        :type="nativeType"
        :value="model ?? ''"
        :min="min"
        :max="max"
        :step="granularity === 'second' ? 1 : undefined"
        :name="name"
        :required="required"
        :disabled="disabled"
        :readonly="readonly"
        :aria-label="label ? undefined : ariaLabel"
        :class="fieldInputClasses"
        @input="onNativeInput"
        @blur="onBlur"
      />
      <DateInput
        v-else
        v-slot="{ state }"
        v-model:value="model"
        :granularity="granularity"
        :hour-cycle="hourCycle"
        :min="min"
        :max="max"
        :unavailable="unavailable"
        :locale="locale"
        :disabled="disabled"
        :read-only="readonly"
        :required="required"
        :name="name"
        :aria-label="label ? undefined : ariaLabel"
        :class="segmentGroupClasses"
        @focusout="onBlur"
      >
        <DateInputSegment
          v-for="segment in state.segments"
          :key="segment.key"
          :segment="segment"
          :class="segmentClasses"
        />
      </DateInput>
      <button
        v-if="showClear"
        type="button"
        :aria-label="clearLabel ?? 'Clear'"
        :class="fieldClearClasses"
        @click="clear"
      >
        <UiIcon name="mdi-close" size="sm" />
      </button>
      <slot name="append" />
    </div>
  </UiField>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DateMatchers, HourCycle } from '@ui-sdk/core/date-input'
import { DateInput, DateInputSegment } from '@ui-sdk/vue/date-input'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  fieldInputClasses,
  type UiFieldDensity,
} from '../field/classes'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from '../field/validation'
import UiField from '../field/UiField.vue'
import { segmentClasses, segmentGroupClasses } from './classes'
import type { NativeOnTouch } from './conversion'
import { useNativePicker, useRootAttrs } from './useDateTimeField'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    name?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<string | null>[]
    validateOn?: ValidateOn
    granularity?: 'day' | 'hour' | 'minute' | 'second'
    hourCycle?: HourCycle
    min?: string
    max?: string
    unavailable?: DateMatchers
    locale?: string
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    clearLabel?: string
    density?: UiFieldDensity
    nativeOnTouch?: NativeOnTouch
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    granularity: 'day',
    hourCycle: undefined,
    min: undefined,
    max: undefined,
    unavailable: undefined,
    locale: undefined,
    disabled: false,
    readonly: false,
    required: false,
    clearable: false,
    clearLabel: undefined,
    density: undefined,
    nativeOnTouch: 'auto',
  },
)

const model = defineModel<string | null>({ default: null })

const useNative = useNativePicker(
  () => props.nativeOnTouch,
  () => props.density,
)
const nativeType = computed(() =>
  props.granularity === 'day' ? 'date' : 'datetime-local',
)

function onNativeInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  model.value = value || null
}

const showClear = computed(
  () =>
    (props.clearable || Boolean(props.clearLabel)) &&
    !props.disabled &&
    !props.readonly &&
    model.value !== null &&
    model.value !== '',
)

function clear() {
  model.value = null
}

const { rootClass, rootStyle } = useRootAttrs()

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
