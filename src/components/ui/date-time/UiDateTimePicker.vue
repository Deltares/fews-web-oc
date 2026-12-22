<template>
  <UiField
    :label="label"
    :name="name"
    :hint="primaryHint"
    :errors="resolvedErrors"
    :disabled="disabled"
    :density="density"
    :class="rootClass"
    :style="rootStyle"
  >
    <div
      data-name="ui-date-time-picker"
      :class="fieldControlBoxClasses"
      :data-disabled="disabled ? '' : undefined"
    >
      <slot name="prepend" />
      <input
        v-if="useNative"
        type="datetime-local"
        :value="isoDateTime ?? ''"
        :min="minDateTime"
        :max="maxDateTime"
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
        :value="isoDateTime"
        :granularity="granularity"
        :hour-cycle="hourCycle"
        :min="minDateTime"
        :max="maxDateTime"
        :locale="resolvedLocale"
        :disabled="disabled"
        :read-only="readonly"
        :required="required"
        :name="name"
        :aria-label="label ? undefined : ariaLabel"
        :class="segmentGroupClasses"
        @value-change="onSegmentChange"
        @focusout="onBlur"
      >
        <DateInputSegment
          v-for="segment in state.segments"
          :key="segment.key"
          :segment="segment"
          :class="segmentClasses"
        />
      </DateInput>
      <span v-if="showTimeZone && timeZoneBadge" :class="timeZoneBadgeClasses">
        {{ timeZoneBadge }}
      </span>
      <button
        v-if="showClear"
        type="button"
        :aria-label="clearLabel ?? t('common.clear')"
        :class="fieldClearClasses"
        @click="clear"
      >
        <UiIcon name="mdi-close" size="sm" />
      </button>
      <UiPopover
        v-if="!useNative"
        v-model:open="popoverOpen"
        align="end"
        :side-offset="4"
      >
        <template #activator="{ props: triggerProps }">
          <button
            v-bind="triggerProps"
            type="button"
            :disabled="disabled || readonly"
            :aria-label="calendarLabel ?? t('common.openCalendar')"
            :class="calendarNavButtonClasses"
          >
            <UiIcon name="mdi-calendar-clock" size="sm" />
          </button>
        </template>
        <div class="tw:flex tw:flex-col tw:gap-3">
          <UiCalendar
            mode="single"
            :model-value="isoDate"
            :min="minDate"
            :max="maxDate"
            :locale="resolvedLocale"
            :time-zone="resolvedTimeZone"
            :disabled="disabled"
            :readonly="readonly"
            @update:model-value="onCalendarSelect"
          />
          <div :class="[calendarFooterClasses, 'tw:justify-between']">
            <span :class="popupTimeLabelClasses">
              {{ resolvedTimeLabel }}
            </span>
            <div :class="popupTimeBoxClasses">
              <TimeInput
                v-slot="{ state }"
                :value="isoTime"
                :granularity="granularity"
                :hour-cycle="hourCycle"
                :locale="resolvedLocale"
                :disabled="disabled"
                :read-only="readonly"
                :aria-label="resolvedTimeLabel"
                :class="segmentGroupClasses"
                @value-change="onPopupTimeChange"
              >
                <TimeInputSegment
                  v-for="segment in state.segments"
                  :key="segment.key"
                  :segment="segment"
                  :class="segmentClasses"
                />
              </TimeInput>
            </div>
          </div>
        </div>
      </UiPopover>
      <slot name="append" />
    </div>
    <p
      v-for="extraHint in extraHints"
      :key="extraHint"
      :class="fieldHintClasses"
    >
      {{ extraHint }}
    </p>
  </UiField>
</template>

<script setup lang="ts">
/**
 * A date and time input with a calendar popup, in place of v-date-input with
 * a time: the value is a `Date`, shown and typed in the display time zone and
 * the app locale. The popup has a calendar for the date and an input for the
 * time. On touch it renders the native input instead, unless `nativeOnTouch`
 * is false.
 */
import { computed, ref, watch } from 'vue'
import { useUiI18n } from '../config'
import type { CalendarValue } from '@ui-sdk/core/calendar'
import type { HourCycle } from '@ui-sdk/core/date-input'
import { DateInput, DateInputSegment } from '@ui-sdk/vue/date-input'
import { TimeInput, TimeInputSegment } from '@ui-sdk/vue/time-input'
import UiIcon from '../icon/UiIcon.vue'
import UiPopover from '../popover/UiPopover.vue'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  fieldHintClasses,
  fieldInputClasses,
  type UiFieldDensity,
} from '../field/classes'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from '../field/validation'
import UiField from '../field/UiField.vue'
import UiCalendar from './UiCalendar.vue'
import {
  calendarFooterClasses,
  calendarNavButtonClasses,
  popupTimeBoxClasses,
  popupTimeLabelClasses,
  segmentClasses,
  segmentGroupClasses,
  timeZoneBadgeClasses,
} from './classes'
import {
  fromIsoDate,
  fromIsoDateTime,
  fromIsoTime,
  getTimeZoneShortName,
  isSameInstant,
  isValidDate,
  toIsoDate,
  toIsoDateTime,
  toIsoTime,
  type DateTimeGranularity,
  type NativeOnTouch,
} from './conversion'
import {
  useAppLocale,
  useDateTimeBounds,
  useDateTimeHints,
  useNativePicker,
  useRootAttrs,
} from './useDateTimeField'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    name?: string
    hint?: string
    /** More hints, listed under the field */
    hints?: string[]
    errors?: string[]
    rules?: ValidationRule<Date | null>[]
    validateOn?: ValidateOn
    min?: Date
    max?: Date
    granularity?: DateTimeGranularity
    hourCycle?: HourCycle
    /** The app locale by default */
    locale?: string
    /** The display time zone by default */
    timeZone?: string
    /** Show the abbreviation of the time zone, like CET */
    showTimeZone?: boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    /** Implies `clearable` */
    clearLabel?: string
    /** The label of the button that opens the calendar */
    calendarLabel?: string
    /** The label of the time input in the popup */
    timeLabel?: string
    density?: UiFieldDensity
    /** The native input on touch: `auto` in touch density or on a touch screen */
    nativeOnTouch?: NativeOnTouch
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    name: undefined,
    hint: undefined,
    hints: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    min: undefined,
    max: undefined,
    granularity: 'minute',
    hourCycle: undefined,
    locale: undefined,
    timeZone: undefined,
    showTimeZone: false,
    disabled: false,
    readonly: false,
    required: false,
    clearable: false,
    clearLabel: undefined,
    calendarLabel: undefined,
    timeLabel: undefined,
    density: undefined,
    nativeOnTouch: 'auto',
  },
)

const model = defineModel<Date | null>({ default: null })

const { t } = useUiI18n()
const resolvedLocale = useAppLocale(() => props.locale)
const resolvedTimeLabel = computed(() => props.timeLabel ?? t('common.time'))

const popoverOpen = ref(false)
const useNative = useNativePicker(
  () => props.nativeOnTouch,
  () => props.density,
)
const { resolvedTimeZone, minDateTime, maxDateTime, minDate, maxDate } =
  useDateTimeBounds({
    min: () => props.min,
    max: () => props.max,
    granularity: () => props.granularity,
    timeZone: () => props.timeZone,
  })
const timeZoneBadge = computed(() =>
  props.showTimeZone
    ? getTimeZoneShortName(
        model.value,
        resolvedTimeZone.value,
        resolvedLocale.value,
      )
    : '',
)

const isoDateTime = ref<string | null>(null)
const isoDate = computed<string | null>(() =>
  isValidDate(model.value)
    ? toIsoDate(model.value, resolvedTimeZone.value)
    : null,
)
const isoTime = computed<string | null>(() =>
  isValidDate(model.value)
    ? toIsoTime(model.value, props.granularity, resolvedTimeZone.value)
    : null,
)

watch(
  [model, resolvedTimeZone, () => props.granularity],
  ([nextDate, zone, granularity]) => {
    const formatted = isValidDate(nextDate)
      ? toIsoDateTime(nextDate, granularity, zone)
      : null
    if (formatted !== isoDateTime.value) {
      isoDateTime.value = formatted
    }
  },
  { immediate: true },
)

function commitDate(next: Date | null) {
  if (isSameInstant(next, model.value)) return
  model.value = next
}

function onSegmentChange(next: string | null) {
  isoDateTime.value = next
  if (!next) {
    commitDate(null)
    return
  }
  const parsed = fromIsoDateTime(next, resolvedTimeZone.value)
  if (parsed) commitDate(parsed)
}

function onNativeInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  isoDateTime.value = value || null
  commitDate(value ? fromIsoDateTime(value, resolvedTimeZone.value) : null)
}

function onCalendarSelect(value: CalendarValue) {
  if (typeof value !== 'string') return
  const next = fromIsoDate(value, model.value, resolvedTimeZone.value)
  if (next) commitDate(next)
}

function onPopupTimeChange(next: string | null) {
  if (!next) return
  const updated = fromIsoTime(next, model.value, resolvedTimeZone.value)
  if (updated) commitDate(updated)
}

const showClear = computed(
  () =>
    (props.clearable || Boolean(props.clearLabel)) &&
    !props.disabled &&
    !props.readonly &&
    isValidDate(model.value),
)

function clear() {
  isoDateTime.value = null
  commitDate(null)
}

const { primaryHint, extraHints } = useDateTimeHints(
  () => props.hint,
  () => props.hints,
)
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
    isoDateTime.value = null
    commitDate(null)
  },
})

defineExpose({ validate, resetValidation })
</script>
