import { defineComponent, h, ref } from 'vue'
import type { CalendarValue } from '@ui-sdk/core/calendar'
import type { DatePickerValue } from '@ui-sdk/core/date-picker'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import UiButton from '../button/UiButton.vue'
import type { UiFieldDensity } from '../field/classes'
import UiIcon from '../icon/UiIcon.vue'
import { frame, type FrameProps } from '../storyFrame'
import {
  UiCalendar,
  UiDateInput,
  UiDatePicker,
  UiDateTimePicker,
  UiDateTimeRangePicker,
  UiPeriodPicker,
  UiTimeInput,
  type UiPeriodUnit,
} from './index'

export const Inputs = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const date = ref<string | null>('2026-10-16')
    const time = ref<string | null>('14:30')
    const timeWithSeconds = ref<string | null>('09:15:45')

    return () => {
      const density = props.density as UiFieldDensity
      return frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 360px;' }, [
          h(UiDateInput, {
            label: 'Start date',
            hint: 'Type day, month and year or use arrow keys',
            locale: 'en-GB',
            density,
            clearable: true,
            modelValue: date.value,
            'onUpdate:modelValue': (v: string | null) => (date.value = v),
          }),
          h('output', { 'data-testid': 'date' }, date.value ?? ''),

          h(UiTimeInput, {
            label: 'Forecast time',
            hourCycle: 24,
            density,
            clearable: true,
            modelValue: time.value,
            'onUpdate:modelValue': (v: string | null) => (time.value = v),
          }),
          h('output', { 'data-testid': 'time' }, time.value ?? ''),

          h(UiTimeInput, {
            label: 'Precise time',
            granularity: 'second',
            hourCycle: 24,
            density,
            modelValue: timeWithSeconds.value,
            'onUpdate:modelValue': (v: string | null) =>
              (timeWithSeconds.value = v),
          }),

          h(UiDateInput, {
            label: 'US format (MM/DD/YYYY, 12h)',
            granularity: 'minute',
            locale: 'en-US',
            density,
            modelValue: '2026-10-16T14:30',
          }),
        ]),
      ])
    }
  },
})

export const Pickers = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const single = ref<DatePickerValue>('2026-10-16')
    const range = ref<DatePickerValue>(['2026-10-10', '2026-10-16'])
    const cal = ref<CalendarValue>('2026-10-16')

    const presets = [
      {
        label: 'Last 7 days',
        value: ['2026-10-10', '2026-10-16'] as DatePickerValue,
      },
      {
        label: 'October',
        value: ['2026-10-01', '2026-10-31'] as DatePickerValue,
      },
    ]

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 420px;' }, [
          h(UiDatePicker, {
            label: 'Forecast date',
            today: '2026-10-16',
            locale: 'en-GB',
            clearable: true,
            modelValue: single.value,
            'onUpdate:modelValue': (v: DatePickerValue) => (single.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'single' },
            typeof single.value === 'string' ? single.value : '',
          ),

          h(UiDatePicker, {
            label: 'Analysis range',
            mode: 'range',
            months: 2,
            monthFormat: 'short',
            today: '2026-10-16',
            locale: 'en-GB',
            presets,
            clearable: true,
            modelValue: range.value,
            'onUpdate:modelValue': (v: DatePickerValue) => (range.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'range' },
            Array.isArray(range.value) ? range.value.join('..') : '',
          ),

          h(UiCalendar, {
            today: '2026-10-16',
            monthYearSelect: true,
            modelValue: cal.value,
            'onUpdate:modelValue': (v: CalendarValue) => (cal.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'calendar' },
            typeof cal.value === 'string' ? cal.value : '',
          ),
        ]),
      ])
  },
})

export const DateTimePicker = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const value = ref<Date | null>(new Date('2026-10-16T12:00:00Z'))
    const min = new Date('2026-10-10T00:00:00Z')
    const max = new Date('2026-10-20T23:00:00Z')
    const timeZone = ref<string>('UTC')
    const externalErrors = ref<string[]>([])
    const updates = ref(0)

    const stepMs = 60 * 60 * 1000
    function step(delta: number) {
      if (!value.value) return
      const next = new Date(value.value.getTime() + delta * stepMs)
      if (next >= min && next <= max) value.value = next
    }

    function setZone(zone: string) {
      timeZone.value = zone
      setDisplayTimeZone(zone)
    }

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 420px;' }, [
          h(
            UiDateTimePicker,
            {
              label: 'What-if start time',
              min,
              max,
              locale: 'en-GB',
              hourCycle: 24,
              density: props.density as UiFieldDensity,
              timeZone: timeZone.value,
              showTimeZone: true,
              clearable: true,
              hints: [
                'Time step: 1 hour',
                'Valid range: 2026-10-10 to 2026-10-20',
              ],
              errors: externalErrors.value,
              modelValue: value.value,
              'onUpdate:modelValue': (v: Date | null) => {
                updates.value += 1
                value.value = v
              },
            },
            {
              append: () => [
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': 'Step back 1 hour',
                    class:
                      'tw:inline-flex tw:items-center tw:justify-center tw:size-(--ui-control-height-sm) tw:border-0 tw:bg-transparent tw:cursor-pointer tw:text-(--ui-on-surface) tw:rounded-(--ui-radius-icon-button) tw:hover:bg-(--ui-hover)',
                    onClick: () => step(-1),
                  },
                  [h(UiIcon, { name: 'mdi-chevron-down', size: 'sm' })],
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': 'Step forward 1 hour',
                    class:
                      'tw:inline-flex tw:items-center tw:justify-center tw:size-(--ui-control-height-sm) tw:border-0 tw:bg-transparent tw:cursor-pointer tw:text-(--ui-on-surface) tw:rounded-(--ui-radius-icon-button) tw:hover:bg-(--ui-hover)',
                    onClick: () => step(1),
                  },
                  [h(UiIcon, { name: 'mdi-chevron-up', size: 'sm' })],
                ),
              ],
            },
          ),
          h('div', { style: 'display: flex; flex-wrap: wrap; gap: 8px;' }, [
            h(
              UiButton,
              {
                variant: 'outlined',
                onClick: () => setZone('UTC'),
              },
              () => 'UTC',
            ),
            h(
              UiButton,
              {
                variant: 'outlined',
                onClick: () => setZone('Europe/Amsterdam'),
              },
              () => 'Europe/Amsterdam',
            ),
            h(
              UiButton,
              {
                variant: 'outlined',
                onClick: () => {
                  value.value = new Date('2026-10-18T06:00:00Z')
                },
              },
              () => 'Set programmatic',
            ),
            h(
              UiButton,
              {
                variant: 'outlined',
                onClick: () => {
                  externalErrors.value = externalErrors.value.length
                    ? []
                    : ['Must align with cardinal time step']
                },
              },
              () => 'Toggle error',
            ),
          ]),
          h(
            'output',
            { 'data-testid': 'iso' },
            value.value ? value.value.toISOString() : '',
          ),
          h('output', { 'data-testid': 'updates' }, String(updates.value)),
        ]),
      ])
  },
})

export const DateTimeRangePicker = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const range = ref<[Date, Date] | null>([
      new Date('2026-10-14T06:00:00Z'),
      new Date('2026-10-16T18:00:00Z'),
    ])
    const presets = [
      {
        label: 'Last 24 hours',
        value: [
          new Date('2026-10-15T18:00:00Z'),
          new Date('2026-10-16T18:00:00Z'),
        ] as [Date, Date],
      },
      {
        label: 'Last 7 days',
        value: [
          new Date('2026-10-09T18:00:00Z'),
          new Date('2026-10-16T18:00:00Z'),
        ] as [Date, Date],
      },
    ]

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 520px;' }, [
          h(UiDateTimeRangePicker, {
            label: 'Forecast window',
            locale: 'en-GB',
            hourCycle: 24,
            timeZone: 'UTC',
            showTimeZone: true,
            clearable: true,
            presets,
            density: props.density as UiFieldDensity,
            modelValue: range.value,
            'onUpdate:modelValue': (v: [Date, Date] | null) =>
              (range.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'dt-range' },
            range.value
              ? `${range.value[0].toISOString()}..${range.value[1].toISOString()}`
              : '',
          ),
        ]),
      ])
  },
})

export const PeriodPicker = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const unit = ref<UiPeriodUnit>('month')
    const period = ref<[string, string] | null>(['2026-03-01', '2026-05-31'])

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 360px;' }, [
          h('div', { style: 'display: flex; gap: 8px;' }, [
            (['day', 'month', 'year'] as UiPeriodUnit[]).map((u) =>
              h(
                UiButton,
                {
                  key: u,
                  variant: unit.value === u ? 'filled' : 'outlined',
                  onClick: () => (unit.value = u),
                },
                () => u,
              ),
            ),
          ]),
          h(UiPeriodPicker, {
            unit: unit.value,
            now: '2026-10-16',
            anchor: '2026-10-16',
            locale: 'en-GB',
            modelValue: period.value,
            'onUpdate:modelValue': (v: [string, string] | null) =>
              (period.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'period' },
            period.value ? period.value.join('..') : '',
          ),
        ]),
      ])
  },
})
