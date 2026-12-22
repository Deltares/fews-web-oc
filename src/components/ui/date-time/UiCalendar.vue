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
    data-name="ui-calendar"
    :class="calendarClasses"
  >
    <div :class="calendarHeaderClasses">
      <CalendarPrevious
        :aria-label="previousLabel ?? t('common.previousMonth')"
        :class="calendarNavButtonClasses"
      >
        <UiIcon name="mdi-chevron-left" size="sm" />
      </CalendarPrevious>
      <div v-if="monthYearSelect" :class="calendarMonthYearClasses">
        <CalendarHeading class="tw:sr-only" />
        <CalendarMonthSelect :class="calendarSelectClasses" />
        <CalendarYearSelect :class="calendarSelectClasses" />
      </div>
      <CalendarHeading v-else :class="calendarHeadingClasses" />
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
  </Calendar>
</template>

<script setup lang="ts">
/**
 * A calendar, in place of v-date-picker without its input: one date, several
 * (`multiple`) or a range, as ISO dates. Today and the selection follow the
 * display time zone and the app locale. The arrow keys move a day or a week,
 * Page Up and Page Down a month, Home and End to the start and end of a week.
 */
import { computed } from 'vue'
import { useUiI18n } from '../config'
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
import UiIcon from '../icon/UiIcon.vue'
import {
  calendarClasses,
  calendarDayClasses,
  calendarGridClasses,
  calendarHeaderClasses,
  calendarHeadingClasses,
  calendarMonthsClasses,
  calendarMonthYearClasses,
  calendarNavButtonClasses,
  calendarSelectClasses,
  calendarWeekdayClasses,
} from './classes'
import { useAppLocale, useToday } from './useDateTimeField'

const props = withDefaults(
  defineProps<{
    mode?: CalendarMode
    min?: string
    max?: string
    unavailable?: DateMatchers
    disabled?: boolean
    readonly?: boolean
    deselectable?: boolean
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
    /** The shortest range in days, in range mode */
    minDays?: number
    /** The longest range in days, in range mode */
    maxDays?: number
    /** A range may span unavailable dates */
    allowUnavailable?: boolean
    /** Selects for the month and year in the header */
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

const { t } = useUiI18n()
const resolvedLocale = useAppLocale(() => props.locale)
const { resolvedTimeZone, resolvedToday } = useToday(
  () => props.timeZone,
  () => props.today,
)
const monthOffsets = computed(() =>
  Array.from({ length: Math.max(1, props.months) }, (_, i) => i),
)
</script>
