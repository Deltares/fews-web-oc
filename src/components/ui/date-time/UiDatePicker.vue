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
      v-if="useNative"
      :class="fieldControlBoxClasses"
      :data-disabled="disabled ? '' : undefined"
    >
      <slot name="prepend" />
      <input
        type="date"
        :value="typeof model === 'string' ? model : ''"
        :min="min"
        :max="max"
        :name="name"
        :required="required"
        :disabled="disabled"
        :readonly="readonly"
        :aria-label="label ? undefined : ariaLabel"
        :class="fieldInputClasses"
        @input="onNativeInput"
        @blur="onBlur"
      />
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
    <DatePicker
      v-else
      v-model:value="model"
      v-model:month="month"
      v-model:open="open"
      :mode="mode"
      :min="min"
      :max="max"
      :unavailable="unavailable"
      :disabled="disabled"
      :read-only="readonly"
      :months="months"
      :page-by="pageBy"
      :locale="locale"
      :week-starts-on="weekStartsOn"
      :weekday-format="weekdayFormat"
      :month-format="monthFormat"
      :fixed-weeks="fixedWeeks"
      :show-outside-days="showOutsideDays"
      :today="resolvedToday"
      :time-zone="resolvedTimeZone"
      :min-days="minDays"
      :max-days="maxDays"
      :allow-unavailable="allowUnavailable"
      :presentation="presentation"
      :name="name"
      :start-name="startName"
      :end-name="endName"
      :required="required"
      class="tw:min-w-0 tw:w-full"
    >
      <div
        ref="fieldBoxRef"
        :class="fieldControlBoxClasses"
        :data-disabled="disabled ? '' : undefined"
      >
        <slot name="prepend" />
        <DatePickerInput
          :placeholder="placeholder"
          :aria-label="startInputLabel"
          :class="fieldInputClasses"
          @blur="onBlur"
        />
        <template v-if="mode === 'range'">
          <span class="tw:text-(--ui-muted) tw:shrink-0" aria-hidden="true"
            >–</span
          >
          <DatePickerInput
            end
            :placeholder="endPlaceholder"
            :aria-label="endAriaLabel ?? 'End date'"
            :class="fieldInputClasses"
            @blur="onBlur"
          />
        </template>
        <button
          v-if="showClear"
          type="button"
          :aria-label="clearLabel ?? 'Clear'"
          :class="fieldClearClasses"
          @click="clear"
        >
          <UiIcon name="mdi-close" size="sm" />
        </button>
        <DatePickerTrigger
          :aria-label="triggerLabel ?? 'Open calendar'"
          :class="calendarNavButtonClasses"
        >
          <UiIcon name="mdi-calendar" size="sm" />
        </DatePickerTrigger>
        <slot name="append" />
      </div>
      <DatePickerContent
        :anchor="fieldBoxRef ?? undefined"
        :side-offset="4"
        :collision-padding="8"
        :class="calendarPopupClasses"
      >
        <div :class="calendarHeaderClasses">
          <CalendarPrevious
            :aria-label="previousLabel"
            :class="calendarNavButtonClasses"
          >
            <UiIcon name="mdi-chevron-left" size="sm" />
          </CalendarPrevious>
          <CalendarHeading :class="calendarHeadingClasses" />
          <CalendarNext
            :aria-label="nextLabel"
            :class="calendarNavButtonClasses"
          >
            <UiIcon name="mdi-chevron-right" size="sm" />
          </CalendarNext>
        </div>
        <div class="tw:flex tw:flex-wrap tw:gap-4">
          <CalendarGrid
            v-for="offset in monthOffsets"
            :key="offset"
            :offset="offset"
            :class="calendarGridClasses"
          >
            <CalendarWeekdays v-slot="{ index }">
              <CalendarWeekday :index="index" :class="calendarWeekdayClasses" />
            </CalendarWeekdays>
            <CalendarWeeks v-slot="{ cell }">
              <CalendarDay :value="cell.date" :class="calendarDayClasses" />
            </CalendarWeeks>
          </CalendarGrid>
        </div>
        <div
          v-if="presets?.length"
          class="tw:flex tw:flex-wrap tw:gap-1.5 tw:mt-3 tw:pt-2 tw:border-t tw:border-t-(--ui-border) tw:border-x-0 tw:border-b-0 tw:border-solid"
        >
          <DatePickerPreset
            v-for="preset in presets"
            :key="preset.label"
            :value="preset.value"
            :class="datePickerPresetClasses"
          >
            {{ preset.label }}
          </DatePickerPreset>
        </div>
      </DatePickerContent>
    </DatePicker>
  </UiField>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DateMatchers, ISOMonth } from '@ui-sdk/core/calendar'
import type { DatePickerMode, DatePickerValue } from '@ui-sdk/core/date-picker'
import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerPreset,
  DatePickerTrigger,
} from '@ui-sdk/vue/date-picker'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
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
import {
  calendarDayClasses,
  calendarGridClasses,
  calendarHeaderClasses,
  calendarHeadingClasses,
  calendarNavButtonClasses,
  calendarPopupClasses,
  calendarWeekdayClasses,
  datePickerPresetClasses,
} from './classes'
import { toIsoDate, type NativeOnTouch } from './conversion'
import { useNativePicker, useRootAttrs } from './useDateTimeField'

export interface UiDatePickerPreset {
  label: string
  value: DatePickerValue
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    startAriaLabel?: string
    endAriaLabel?: string
    placeholder?: string
    endPlaceholder?: string
    name?: string
    startName?: string
    endName?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<DatePickerValue>[]
    validateOn?: ValidateOn
    mode?: DatePickerMode
    min?: string
    max?: string
    unavailable?: DateMatchers
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    clearLabel?: string
    density?: UiFieldDensity
    months?: number
    pageBy?: 'month' | 'page'
    locale?: string
    weekStartsOn?: number
    weekdayFormat?: 'narrow' | 'short' | 'long' | 'two-letter'
    monthFormat?: 'narrow' | 'short' | 'long'
    fixedWeeks?: boolean
    showOutsideDays?: boolean
    today?: string
    timeZone?: string
    minDays?: number
    maxDays?: number
    allowUnavailable?: boolean
    presentation?: 'auto' | 'popover' | 'sheet'
    presets?: UiDatePickerPreset[]
    triggerLabel?: string
    previousLabel?: string
    nextLabel?: string
    nativeOnTouch?: NativeOnTouch
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    startAriaLabel: undefined,
    endAriaLabel: undefined,
    placeholder: undefined,
    endPlaceholder: undefined,
    name: undefined,
    startName: undefined,
    endName: undefined,
    hint: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    mode: 'single',
    min: undefined,
    max: undefined,
    unavailable: undefined,
    disabled: false,
    readonly: false,
    required: false,
    clearable: false,
    clearLabel: undefined,
    density: undefined,
    months: 1,
    pageBy: 'month',
    locale: undefined,
    weekStartsOn: undefined,
    weekdayFormat: 'two-letter',
    monthFormat: 'long',
    fixedWeeks: false,
    showOutsideDays: true,
    today: undefined,
    timeZone: undefined,
    minDays: undefined,
    maxDays: undefined,
    allowUnavailable: false,
    presentation: 'auto',
    presets: undefined,
    triggerLabel: undefined,
    previousLabel: undefined,
    nextLabel: undefined,
    nativeOnTouch: 'auto',
  },
)

const model = defineModel<DatePickerValue>({ default: null })
const month = defineModel<ISOMonth | undefined>('month', { default: undefined })
const open = defineModel<boolean>('open', { default: false })

const fieldBoxRef = ref<HTMLElement | null>(null)
const nativePicker = useNativePicker(
  () => props.nativeOnTouch,
  () => props.density,
)
const useNative = computed(() => props.mode === 'single' && nativePicker.value)

const resolvedTimeZone = computed(() => props.timeZone ?? getDisplayTimeZone())
const resolvedToday = computed(
  () => props.today ?? toIsoDate(new Date(), resolvedTimeZone.value),
)
const monthOffsets = computed(() =>
  Array.from({ length: Math.max(1, props.months) }, (_, i) => i),
)

const startInputLabel = computed(() => {
  if (props.mode === 'range') return props.startAriaLabel ?? 'Start date'
  return props.label ? undefined : props.ariaLabel
})

function onNativeInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  model.value = value || null
}

const showClear = computed(
  () =>
    (props.clearable || Boolean(props.clearLabel)) &&
    !props.disabled &&
    !props.readonly &&
    model.value !== null,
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
