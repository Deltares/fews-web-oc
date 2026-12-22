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
      data-name="ui-date-time-range-picker"
      :class="[fieldControlBoxClasses, 'tw:flex-wrap']"
      :data-disabled="disabled ? '' : undefined"
    >
      <slot name="prepend" />
      <template v-if="useNative">
        <input
          type="datetime-local"
          :value="startIsoDateTime ?? ''"
          :min="minDateTime"
          :max="maxDateTime"
          :step="granularity === 'second' ? 1 : undefined"
          :name="startName"
          :required="required"
          :disabled="disabled"
          :readonly="readonly"
          :aria-label="resolvedStartAriaLabel"
          :class="fieldInputClasses"
          @input="onNativeStartInput"
          @blur="onBlur"
        />
        <span :class="rangeSeparatorClasses" aria-hidden="true">–</span>
        <input
          type="datetime-local"
          :value="endIsoDateTime ?? ''"
          :min="startIsoDateTime ?? minDateTime"
          :max="maxDateTime"
          :step="granularity === 'second' ? 1 : undefined"
          :name="endName"
          :required="required"
          :disabled="disabled"
          :readonly="readonly"
          :aria-label="resolvedEndAriaLabel"
          :class="fieldInputClasses"
          @input="onNativeEndInput"
          @blur="onBlur"
        />
      </template>
      <div v-else :class="rangeInputsClasses">
        <DateInput
          v-slot="{ state }"
          :value="startIsoDateTime"
          :granularity="granularity"
          :hour-cycle="hourCycle"
          :min="minDateTime"
          :max="maxDateTime"
          :locale="resolvedLocale"
          :disabled="disabled"
          :read-only="readonly"
          :required="required"
          :name="startName"
          :aria-label="resolvedStartAriaLabel"
          :class="rangeSegmentGroupClasses"
          @value-change="onStartSegmentChange"
          @focusout="onBlur"
        >
          <DateInputSegment
            v-for="segment in state.segments"
            :key="segment.key"
            :segment="segment"
            :class="segmentClasses"
          />
        </DateInput>
        <span :class="rangeSeparatorClasses" aria-hidden="true">–</span>
        <DateInput
          v-slot="{ state }"
          :value="endIsoDateTime"
          :granularity="granularity"
          :hour-cycle="hourCycle"
          :min="startIsoDateTime ?? minDateTime"
          :max="maxDateTime"
          :locale="resolvedLocale"
          :disabled="disabled"
          :read-only="readonly"
          :required="required"
          :name="endName"
          :aria-label="resolvedEndAriaLabel"
          :class="rangeSegmentGroupClasses"
          @value-change="onEndSegmentChange"
          @focusout="onBlur"
        >
          <DateInputSegment
            v-for="segment in state.segments"
            :key="segment.key"
            :segment="segment"
            :class="segmentClasses"
          />
        </DateInput>
      </div>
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
            <UiIcon name="mdi-calendar-range" size="sm" />
          </button>
        </template>
        <div class="tw:flex tw:flex-col tw:gap-3">
          <UiCalendar
            mode="range"
            :months="months"
            :model-value="isoDateRange"
            :min="minDate"
            :max="maxDate"
            :locale="resolvedLocale"
            :time-zone="resolvedTimeZone"
            :disabled="disabled"
            :readonly="readonly"
            @update:model-value="onCalendarRangeSelect"
          />
          <div :class="[calendarFooterClasses, 'tw:justify-between']">
            <div
              v-for="item in popupTimeInputs"
              :key="item.key"
              class="tw:inline-flex tw:items-center tw:gap-1.5"
            >
              <span :class="popupTimeLabelClasses">
                {{ item.label }}
              </span>
              <div :class="popupTimeBoxClasses">
                <TimeInput
                  v-slot="{ state }"
                  :value="item.value"
                  :granularity="granularity"
                  :hour-cycle="hourCycle"
                  :locale="resolvedLocale"
                  :disabled="disabled"
                  :read-only="readonly"
                  :aria-label="item.label"
                  :class="segmentGroupClasses"
                  @value-change="item.onChange"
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
          <div v-if="presets?.length" :class="calendarPresetsClasses">
            <button
              v-for="preset in presets"
              :key="preset.label"
              type="button"
              :data-selected="isPresetSelected(preset.value) ? '' : undefined"
              :class="datePickerPresetClasses"
              @click="applyPreset(preset.value)"
            >
              {{ preset.label }}
            </button>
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
 * A range of two date-times, in place of a pair of v-date-inputs: the value
 * is `[start, end]` as `Date`s, shown and typed in the display time zone and
 * the app locale. The popup has a range calendar, a time input for each end
 * and presets. The value only changes once both ends are valid and the start
 * is not after the end; until then the field has an error, so the form is not
 * valid. On touch it renders two native inputs instead, unless
 * `nativeOnTouch` is false.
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
  calendarPresetsClasses,
  datePickerPresetClasses,
  popupTimeBoxClasses,
  popupTimeLabelClasses,
  rangeInputsClasses,
  rangeSegmentGroupClasses,
  rangeSeparatorClasses,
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

export interface UiDateTimeRangePreset {
  label: string
  value: [Date, Date]
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    /** The form name of the start */
    startName?: string
    /** The form name of the end */
    endName?: string
    /** The label of the start input */
    startAriaLabel?: string
    /** The label of the end input */
    endAriaLabel?: string
    /** The label of the start time input in the popup */
    startTimeLabel?: string
    /** The label of the end time input in the popup */
    endTimeLabel?: string
    hint?: string
    /** More hints, listed under the field */
    hints?: string[]
    errors?: string[]
    rules?: ValidationRule<[Date, Date] | null>[]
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
    /** Months shown side by side in the popup */
    months?: number
    /** Shortcuts under the calendar, like Last 24 hours */
    presets?: UiDateTimeRangePreset[]
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    /** Implies `clearable` */
    clearLabel?: string
    /** The label of the button that opens the calendar */
    calendarLabel?: string
    density?: UiFieldDensity
    /** The native inputs on touch: `auto` in touch density or on a touch screen */
    nativeOnTouch?: NativeOnTouch
  }>(),
  {
    label: undefined,
    name: undefined,
    startName: undefined,
    endName: undefined,
    startAriaLabel: undefined,
    endAriaLabel: undefined,
    startTimeLabel: undefined,
    endTimeLabel: undefined,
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
    months: 1,
    presets: undefined,
    disabled: false,
    readonly: false,
    required: false,
    clearable: false,
    clearLabel: undefined,
    calendarLabel: undefined,
    density: undefined,
    nativeOnTouch: 'auto',
  },
)

const model = defineModel<[Date, Date] | null>({ default: null })

const { t } = useUiI18n()
const resolvedLocale = useAppLocale(() => props.locale)
const resolvedStartAriaLabel = computed(
  () => props.startAriaLabel ?? t('common.startDateTime'),
)
const resolvedEndAriaLabel = computed(
  () => props.endAriaLabel ?? t('common.endDateTime'),
)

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
        model.value?.[0],
        resolvedTimeZone.value,
        resolvedLocale.value,
      )
    : '',
)

const startIsoDateTime = ref<string | null>(null)
const endIsoDateTime = ref<string | null>(null)

const isoDateRange = computed<CalendarValue>(() => {
  if (!model.value) return null
  const [start, end] = model.value
  if (!isValidDate(start) || !isValidDate(end)) return null
  return [
    toIsoDate(start, resolvedTimeZone.value),
    toIsoDate(end, resolvedTimeZone.value),
  ]
})

const startIsoTime = computed<string | null>(() =>
  isValidDate(model.value?.[0])
    ? toIsoTime(model.value[0], props.granularity, resolvedTimeZone.value)
    : null,
)
const endIsoTime = computed<string | null>(() =>
  isValidDate(model.value?.[1])
    ? toIsoTime(model.value[1], props.granularity, resolvedTimeZone.value)
    : null,
)

const popupTimeInputs = computed(() => [
  {
    key: 'start',
    label: props.startTimeLabel ?? t('common.startTime'),
    value: startIsoTime.value,
    onChange: onStartPopupTimeChange,
  },
  {
    key: 'end',
    label: props.endTimeLabel ?? t('common.endTime'),
    value: endIsoTime.value,
    onChange: onEndPopupTimeChange,
  },
])

watch(
  [model, resolvedTimeZone, () => props.granularity],
  ([nextRange, zone, granularity]) => {
    const nextStart = isValidDate(nextRange?.[0])
      ? toIsoDateTime(nextRange[0], granularity, zone)
      : null
    const nextEnd = isValidDate(nextRange?.[1])
      ? toIsoDateTime(nextRange[1], granularity, zone)
      : null
    if (nextStart !== startIsoDateTime.value) startIsoDateTime.value = nextStart
    if (nextEnd !== endIsoDateTime.value) endIsoDateTime.value = nextEnd
  },
  { immediate: true },
)

function isSameRange(
  a: [Date, Date] | null | undefined,
  b: [Date, Date] | null | undefined,
): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  return isSameInstant(a[0], b[0]) && isSameInstant(a[1], b[1])
}

function commitRange(next: [Date, Date] | null) {
  if (isSameRange(next, model.value)) return
  model.value = next
}

function tryCommitFromStrings(startStr: string | null, endStr: string | null) {
  if (!startStr && !endStr) {
    commitRange(null)
    return
  }
  if (!startStr || !endStr) return
  const start = fromIsoDateTime(startStr, resolvedTimeZone.value)
  const end = fromIsoDateTime(endStr, resolvedTimeZone.value)
  if (start && end && start.getTime() <= end.getTime()) {
    commitRange([start, end])
  }
}

function onStartSegmentChange(next: string | null) {
  startIsoDateTime.value = next
  tryCommitFromStrings(next, endIsoDateTime.value)
}

function onEndSegmentChange(next: string | null) {
  endIsoDateTime.value = next
  tryCommitFromStrings(startIsoDateTime.value, next)
}

function onNativeStartInput(event: Event) {
  const value = (event.target as HTMLInputElement).value || null
  startIsoDateTime.value = value
  tryCommitFromStrings(value, endIsoDateTime.value)
}

function onNativeEndInput(event: Event) {
  const value = (event.target as HTMLInputElement).value || null
  endIsoDateTime.value = value
  tryCommitFromStrings(startIsoDateTime.value, value)
}

function onCalendarRangeSelect(value: CalendarValue) {
  if (!Array.isArray(value) || value.length !== 2) return
  const start = fromIsoDate(value[0], model.value?.[0], resolvedTimeZone.value)
  const end = fromIsoDate(value[1], model.value?.[1], resolvedTimeZone.value)
  if (!start || !end) return
  commitRange(start.getTime() <= end.getTime() ? [start, end] : [end, start])
}

function onStartPopupTimeChange(next: string | null) {
  if (!next || !model.value) return
  const start = fromIsoTime(next, model.value[0], resolvedTimeZone.value)
  if (start && start.getTime() <= model.value[1].getTime()) {
    commitRange([start, model.value[1]])
  }
}

function onEndPopupTimeChange(next: string | null) {
  if (!next || !model.value) return
  const end = fromIsoTime(next, model.value[1], resolvedTimeZone.value)
  if (end && model.value[0].getTime() <= end.getTime()) {
    commitRange([model.value[0], end])
  }
}

function isPresetSelected(presetValue: [Date, Date]): boolean {
  return isSameRange(presetValue, model.value)
}

function applyPreset(presetValue: [Date, Date]) {
  commitRange([new Date(presetValue[0]), new Date(presetValue[1])])
  popoverOpen.value = false
}

const showClear = computed(
  () =>
    (props.clearable || Boolean(props.clearLabel)) &&
    !props.disabled &&
    !props.readonly &&
    model.value !== null,
)

function clear() {
  startIsoDateTime.value = null
  endIsoDateTime.value = null
  commitRange(null)
}

// The value keeps the last valid range, so say that what is shown is not it
const draftErrors = computed(() => {
  const start = startIsoDateTime.value
  const end = endIsoDateTime.value
  if (!start && !end) return []
  if (!start || !end) return [t('common.incompleteRange')]
  const startDate = fromIsoDateTime(start, resolvedTimeZone.value)
  const endDate = fromIsoDateTime(end, resolvedTimeZone.value)
  return startDate && endDate && startDate.getTime() > endDate.getTime()
    ? [t('common.endBeforeStart')]
    : []
})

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
  externalErrors: () => [...props.errors, ...draftErrors.value],
  validateOn: () => props.validateOn,
  onReset: () => {
    clear()
  },
})

defineExpose({ validate, resetValidation })
</script>
