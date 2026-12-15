<template>
  <Calendar
    v-model:value="model"
    v-model:month="month"
    :mode="mode"
    :min="min"
    :max="max"
    :unavailable="unavailable"
    :disabled="disabled"
    :read-only="readonly"
    :deselectable="deselectable"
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
    class="tw:inline-flex tw:flex-col tw:gap-2 tw:select-none tw:data-disabled:opacity-50"
  >
    <div :class="calendarHeaderClasses">
      <CalendarPrevious
        :aria-label="previousLabel"
        :class="calendarNavButtonClasses"
      >
        <UiIcon name="mdi-chevron-left" size="sm" />
      </CalendarPrevious>
      <div
        v-if="monthYearSelect"
        class="tw:flex tw:items-center tw:justify-center tw:gap-1 tw:flex-1"
      >
        <CalendarHeading class="tw:sr-only" />
        <CalendarMonthSelect :class="calendarSelectClasses" />
        <CalendarYearSelect :class="calendarSelectClasses" />
      </div>
      <CalendarHeading v-else :class="calendarHeadingClasses" />
      <CalendarNext :aria-label="nextLabel" :class="calendarNavButtonClasses">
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
  </Calendar>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type {
  CalendarMode,
  CalendarValue,
  DateMatchers,
  ISOMonth,
} from '@ui-sdk/core/calendar'
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarMonthSelect,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  CalendarYearSelect,
} from '@ui-sdk/vue/calendar'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import UiIcon from '../icon/UiIcon.vue'
import {
  calendarDayClasses,
  calendarGridClasses,
  calendarHeaderClasses,
  calendarHeadingClasses,
  calendarNavButtonClasses,
  calendarSelectClasses,
  calendarWeekdayClasses,
} from './classes'
import { toIsoDate } from './conversion'

const props = withDefaults(
  defineProps<{
    mode?: CalendarMode
    min?: string
    max?: string
    unavailable?: DateMatchers
    disabled?: boolean
    readonly?: boolean
    deselectable?: boolean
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
    monthYearSelect?: boolean
    previousLabel?: string
    nextLabel?: string
  }>(),
  {
    mode: 'single',
    min: undefined,
    max: undefined,
    unavailable: undefined,
    disabled: false,
    readonly: false,
    deselectable: false,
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
    monthYearSelect: false,
    previousLabel: undefined,
    nextLabel: undefined,
  },
)

const model = defineModel<CalendarValue>({ default: null })
const month = defineModel<ISOMonth | undefined>('month', { default: undefined })

const resolvedTimeZone = computed(() => props.timeZone ?? getDisplayTimeZone())
const resolvedToday = computed(
  () => props.today ?? toIsoDate(new Date(), resolvedTimeZone.value),
)
const monthOffsets = computed(() =>
  Array.from({ length: Math.max(1, props.months) }, (_, i) => i),
)
</script>
