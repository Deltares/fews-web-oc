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
        :locale="locale"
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
      <span
        v-if="showTimeZone && timeZoneBadge"
        class="tw:shrink-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted) tw:select-none"
      >
        {{ timeZoneBadge }}
      </span>
      <button
        v-if="showClear"
        type="button"
        :aria-label="clearLabel ?? 'Clear'"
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
            :aria-label="calendarLabel ?? 'Open calendar'"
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
            :locale="locale"
            :time-zone="resolvedTimeZone"
            :disabled="disabled"
            :readonly="readonly"
            @update:model-value="onCalendarSelect"
          />
          <div
            class="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:pt-2 tw:border-t tw:border-t-(--ui-border) tw:border-x-0 tw:border-b-0 tw:border-solid"
          >
            <span class="tw:text-(length:--ui-font-size) tw:text-(--ui-muted)">
              {{ timeLabel }}
            </span>
            <div
              class="tw:inline-flex tw:items-center tw:h-(--ui-control-height-sm) tw:px-2 tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:bg-(--ui-surface)"
            >
              <TimeInput
                v-slot="{ state }"
                :value="isoTime"
                :granularity="granularity"
                :hour-cycle="hourCycle"
                :locale="locale"
                :disabled="disabled"
                :read-only="readonly"
                :aria-label="timeLabel"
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
import { computed, ref, watch } from 'vue'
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
  calendarNavButtonClasses,
  segmentClasses,
  segmentGroupClasses,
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
    hints?: string[]
    errors?: string[]
    rules?: ValidationRule<Date | null>[]
    validateOn?: ValidateOn
    min?: Date
    max?: Date
    granularity?: DateTimeGranularity
    hourCycle?: HourCycle
    locale?: string
    timeZone?: string
    showTimeZone?: boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    clearLabel?: string
    calendarLabel?: string
    timeLabel?: string
    density?: UiFieldDensity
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
    timeLabel: 'Time',
    density: undefined,
    nativeOnTouch: 'auto',
  },
)

const model = defineModel<Date | null>({ default: null })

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
    ? getTimeZoneShortName(model.value, resolvedTimeZone.value, props.locale)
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
