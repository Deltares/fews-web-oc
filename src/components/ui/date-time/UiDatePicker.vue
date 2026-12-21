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
      data-name="ui-date-picker"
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
        :aria-label="clearLabel ?? t('common.clear')"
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
      :locale="resolvedLocale"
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
        data-name="ui-date-picker"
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
          <span :class="rangeSeparatorClasses" aria-hidden="true">–</span>
          <DatePickerInput
            end
            :placeholder="endPlaceholder"
            :aria-label="endAriaLabel ?? t('common.endDate')"
            :class="fieldInputClasses"
            @blur="onBlur"
          />
        </template>
        <button
          v-if="showClear"
          type="button"
          :aria-label="clearLabel ?? t('common.clear')"
          :class="fieldClearClasses"
          @click="clear"
        >
          <UiIcon name="mdi-close" size="sm" />
        </button>
        <DatePickerTrigger
          :aria-label="triggerLabel ?? t('common.openCalendar')"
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
            :aria-label="previousLabel ?? t('common.previousMonth')"
            :class="calendarNavButtonClasses"
          >
            <UiIcon name="mdi-chevron-left" size="sm" />
          </CalendarPrevious>
          <CalendarHeading :class="calendarHeadingClasses" />
          <CalendarNext
            :aria-label="nextLabel ?? t('common.nextMonth')"
            :class="calendarNavButtonClasses"
          >
            <UiIcon name="mdi-chevron-right" size="sm" />
          </CalendarNext>
        </div>
        <div :class="calendarMonthsClasses">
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
          :class="[calendarPresetsClasses, 'tw:mt-3']"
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
/**
 * A date input with a calendar popup, in place of v-date-input: one date or
 * a range (`mode="range"`), as ISO dates. Type the date, or open the calendar
 * with the button; presets set a value in one press. Today follows the display
 * time zone, formats the app locale. On touch, a single date renders the
 * native input instead, unless `nativeOnTouch` is false.
 */
import { computed, ref } from 'vue'
import { useUiI18n } from '../config'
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
  calendarMonthsClasses,
  calendarNavButtonClasses,
  calendarPopupClasses,
  calendarPresetsClasses,
  calendarWeekdayClasses,
  datePickerPresetClasses,
  rangeSeparatorClasses,
} from './classes'
import type { NativeOnTouch } from './conversion'
import {
  useAppLocale,
  useNativePicker,
  useRootAttrs,
  useToday,
} from './useDateTimeField'

export interface UiDatePickerPreset {
  label: string
  value: DatePickerValue
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    /** The label of the start input, in range mode */
    startAriaLabel?: string
    /** The label of the end input, in range mode */
    endAriaLabel?: string
    placeholder?: string
    /** The placeholder of the end input, in range mode */
    endPlaceholder?: string
    name?: string
    /** The form name of the start, in range mode */
    startName?: string
    /** The form name of the end, in range mode */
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
    /** Implies `clearable` */
    clearLabel?: string
    density?: UiFieldDensity
    /** Months shown side by side */
    months?: number
    /** The previous and next buttons move a month or all months shown */
    pageBy?: 'month' | 'page'
    /** The app locale by default */
    locale?: string
    weekStartsOn?: number
    weekdayFormat?: 'narrow' | 'short' | 'long' | 'two-letter'
    monthFormat?: 'narrow' | 'short' | 'long'
    fixedWeeks?: boolean
    showOutsideDays?: boolean
    /** Today, as an ISO date; in `timeZone` by default */
    today?: string
    /** The display time zone by default */
    timeZone?: string
    minDays?: number
    maxDays?: number
    allowUnavailable?: boolean
    /** A popover, or a sheet from the bottom on small screens with `auto` */
    presentation?: 'auto' | 'popover' | 'sheet'
    /** Shortcuts under the calendar, like Today or Last 7 days */
    presets?: UiDatePickerPreset[]
    /** The label of the button that opens the calendar */
    triggerLabel?: string
    previousLabel?: string
    nextLabel?: string
    /** The native input on touch, in single mode: `auto` in touch density or on a touch screen */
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

const { t } = useUiI18n()
const resolvedLocale = useAppLocale(() => props.locale)
const { resolvedTimeZone, resolvedToday } = useToday(
  () => props.timeZone,
  () => props.today,
)
const monthOffsets = computed(() =>
  Array.from({ length: Math.max(1, props.months) }, (_, i) => i),
)

const startInputLabel = computed(() => {
  if (props.mode === 'range') {
    return props.startAriaLabel ?? t('common.startDate')
  }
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
