import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  ref,
  watch,
  type PropType,
} from 'vue'
import UiThemeProvider from '@/components/ui/theme/UiThemeProvider.vue'
import { dateChangesByHand } from '@/services/useSelectedDate/dateChangesByHand'
import DateTimeSlider from './DateTimeSlider.vue'
import DateTimeSliderValues from './DateTimeSliderValues.vue'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { systemTimeAuthority } from '@/services/system-time'
import type { ColourScale } from '@/stores/colourScales'

// Hourly dates over two weeks
const dates = Array.from(
  { length: 14 * 24 },
  (_, i) => new Date(Date.UTC(2025, 0, 1, i)),
)

// Hourly local dates over three days starting at noon, so that hour ticks
// come before the first day boundary
const noonDates = Array.from(
  { length: 3 * 24 },
  (_, i) => new Date(2025, 0, 1, 12 + i),
)

const story =
  (width: number, storyDates = dates) =>
  () =>
    h('div', { style: `padding-top: 120px; width: ${width}px` }, [
      h(DateTimeSlider, {
        dates: storyDates,
        selectedDate: storyDates[10],
        doFollowNow: false,
      }),
    ])

// Dates of different widths: day 9 and 10, and another month and time zone
const unevenDates = [
  new Date('2025-01-09T11:00:00Z'),
  new Date('2025-01-10T11:00:00Z'),
  new Date('2025-09-30T11:00:00Z'),
  new Date('2025-10-01T11:00:00Z'),
  new Date('2025-11-01T11:00:00Z'),
]

export const ExtraWide = story(2000)
export const Wide = story(1000)
export const Narrow = story(360)
export const NarrowUnevenDates = () =>
  h('div', { style: 'padding-top: 120px; width: 360px' }, [
    h(DateTimeSlider, { dates: unevenDates, doFollowNow: false }),
  ])
export const NarrowFromNoon = story(360, noonDates)
export const WideDark = () =>
  h(UiThemeProvider, { theme: 'dark', withBackground: true }, story(1000))

// Floating panel as in the spatial display, with the thumb at the start so it
// sits in the rounded corner
const floating = (width: number, cornerRadius: number) => () =>
  h('div', { style: `padding: 120px 5px 5px; width: ${width}px` }, [
    h(DateTimeSlider, {
      dates,
      selectedDate: dates[0],
      doFollowNow: false,
      'data-testid': 'floating-panel',
      style: {
        '--datetime-slider-corner-radius': `${cornerRadius}px`,
        backgroundColor:
          'color-mix(in srgb, var(--ui-surface) 80%, transparent)',
        boxShadow: '0 0 5px rgba(0, 0, 0, 0.5)',
      },
    }),
  ])

export const FloatingDesktop = floating(1000, 15)

// Full width panel at the bottom of a phone screen, with the content inset to
// clear the rounded screen corners
export const Phone = () =>
  h('div', { style: 'padding-top: 120px; width: 390px' }, [
    h(DateTimeSlider, {
      dates,
      selectedDate: dates[0],
      doFollowNow: false,
      'data-testid': 'floating-panel',
      style: {
        '--datetime-slider-safe-corner-radius': '55px',
        backgroundColor:
          'color-mix(in srgb, var(--ui-surface) 80%, transparent)',
        boxShadow: '0 0 5px rgba(0, 0, 0, 0.5)',
      },
    }),
  ])

// Shows the selected date and the models, to test the events
export const Stateful = defineComponent({
  setup() {
    const selectedDate = ref(dates[10])
    const doFollowNow = ref(true)
    const showSnapshotFrames = ref(false)
    return () =>
      h('div', { style: 'padding-top: 120px; width: 1000px' }, [
        h(DateTimeSlider, {
          dates,
          now: dates[10],
          selectedDate: selectedDate.value,
          'onUpdate:selectedDate': (date: Date) => (selectedDate.value = date),
          doFollowNow: doFollowNow.value,
          'onUpdate:doFollowNow': (value: boolean) =>
            (doFollowNow.value = value),
          showSnapshotFrames: showSnapshotFrames.value,
          'onUpdate:showSnapshotFrames': (value: boolean) =>
            (showSnapshotFrames.value = value),
        }),
        h(
          'output',
          { 'data-testid': 'index' },
          String(dates.indexOf(selectedDate.value)),
        ),
        h('output', { 'data-testid': 'following' }, String(doFollowNow.value)),
        h(
          'output',
          { 'data-testid': 'snapshots' },
          String(showSnapshotFrames.value),
        ),
      ])
  },
})

export const NoDates = () => h(DateTimeSlider, { dates: [] })

/**
 * What the slider tells a display about the choice of the user. It follows a
 * specified time between the hours of a made-up day.
 */
export const Choosing = defineComponent({
  props: {
    now: { type: String, default: '2026-12-25T10:40:00.000Z' },
    autoPlay: { type: Boolean, default: false },
    isLoading: { type: Boolean, default: false },
    /** The display has no slider any more */
    isRemoved: { type: Boolean, default: false },
  },
  setup(props) {
    const hourly = Array.from(
      { length: 24 },
      (_, hour) => new Date(Date.UTC(2026, 11, 25, hour)),
    )
    const selectedDate = ref<Date>()
    const doFollowNow = ref(true)
    const busy = ref(false)
    const held = ref(false)
    const abandoned = ref(0)
    const changesAtStart = dateChangesByHand.value
    const output = (name: string, value: unknown) =>
      h('output', { 'data-testid': name }, String(value))
    return () =>
      h('div', { style: 'padding-top: 120px; width: 700px' }, [
        props.isRemoved
          ? null
          : h(DateTimeSlider, {
              dates: hourly,
              now: new Date(props.now),
              autoPlay: props.autoPlay,
              isLoading: props.isLoading,
              playInterval: 100,
              selectedDate: selectedDate.value,
              'onUpdate:selectedDate': (date: Date) =>
                (selectedDate.value = date),
              doFollowNow: doFollowNow.value,
              'onUpdate:doFollowNow': (value: boolean) =>
                (doFollowNow.value = value),
              busy: busy.value,
              'onUpdate:busy': (value: boolean) => (busy.value = value),
              held: held.value,
              'onUpdate:held': (value: boolean) => (held.value = value),
              onPlayAbandoned: () => abandoned.value++,
            }),
        output('selected', selectedDate.value?.toISOString()),
        output('following', doFollowNow.value),
        output('busy', busy.value),
        output('held', held.value),
        output('abandoned', abandoned.value),
        output('by-hand', dateChangesByHand.value - changesAtStart),
      ])
  },
})

/**
 * A time that was asked for from outside, such as the time in the URL, while
 * the dates of the display arrive. `steps` are the hours between the dates
 * of each source that has answered so far, on a made-up day.
 */
export const Requested = defineComponent({
  props: {
    requested: { type: String, default: '2026-12-25T08:00:00.000Z' },
    steps: { type: Array as PropType<number[]>, default: () => [] },
    width: { type: Number, default: 700 },
    autoPlay: { type: Boolean, default: false },
  },
  setup(props) {
    const selectedDate = ref<Date | undefined>(new Date(props.requested))
    const requestedDate = ref<Date | undefined>(new Date(props.requested))
    const doFollowNow = ref(false)
    const busy = ref(false)
    const changesAtStart = dateChangesByHand.value
    // Another time is asked for, such as by the back button of the browser
    watch(
      () => props.requested,
      (requested) => (requestedDate.value = new Date(requested)),
    )
    const storyDates = computed(() => {
      const hours = new Set<number>()
      for (const step of props.steps) {
        for (let hour = 0; hour < 24; hour += step) hours.add(hour)
      }
      return [...hours]
        .sort((first, second) => first - second)
        .map((hour) => new Date(Date.UTC(2026, 11, 25, hour)))
    })
    const output = (name: string, value: Date | boolean | undefined) =>
      h(
        'output',
        { 'data-testid': name },
        value instanceof Date ? value.toISOString() : String(value),
      )
    return () =>
      h('div', { style: `padding-top: 120px; width: ${props.width}px` }, [
        h(DateTimeSlider, {
          dates: storyDates.value,
          autoPlay: props.autoPlay,
          selectedDate: selectedDate.value,
          'onUpdate:selectedDate': (date: Date) => (selectedDate.value = date),
          doFollowNow: doFollowNow.value,
          'onUpdate:doFollowNow': (value: boolean) =>
            (doFollowNow.value = value),
          requestedDate: requestedDate.value,
          'onUpdate:requestedDate': (date: Date | undefined) =>
            (requestedDate.value = date),
          busy: busy.value,
          'onUpdate:busy': (value: boolean) => (busy.value = value),
        }),
        output('selected', selectedDate.value),
        output('requested', requestedDate.value),
        output('busy', busy.value),
        // How often the user chose another date by hand
        h(
          'output',
          { 'data-testid': 'by-hand' },
          String(dateChangesByHand.value - changesAtStart),
        ),
      ])
  },
})

const HOUR_MS = 3_600_000

/**
 * Autoplay over hourly dates with `before` steps up to now and `after` steps
 * from then on
 */
export const AutoPlay = defineComponent({
  props: {
    before: { type: Number, default: 40 },
    after: { type: Number, default: 0 },
    mapKey: { type: String, default: 'first' },
    width: { type: Number, default: 700 },
    playInterval: { type: Number, default: 100 },
    /** A step that is asked for from outside, as by the address */
    asked: Number,
    /** A step that is chosen outside the slider, as in the snapshot strip */
    chosen: Number,
  },
  setup(props) {
    const thisHour = Math.round(Date.now() / HOUR_MS) * HOUR_MS
    const storyDates = computed(() =>
      Array.from(
        { length: props.before + props.after + 1 },
        (_, i) => new Date(thisHour + (i - props.before) * HOUR_MS),
      ),
    )
    const selectedDate = ref<Date>()
    const doFollowNow = ref(true)
    const requestedDate = ref<Date>()
    watch(
      () => props.asked,
      (step) => {
        if (step === undefined) return
        requestedDate.value = storyDates.value[step]
        doFollowNow.value = false
      },
    )
    watch(
      () => props.chosen,
      (step) => {
        if (step === undefined) return
        requestedDate.value = undefined
        doFollowNow.value = false
        selectedDate.value = storyDates.value[step]
      },
    )
    return () =>
      h('div', { style: `padding-top: 120px; width: ${props.width}px` }, [
        h(DateTimeSlider, {
          dates: storyDates.value,
          autoPlay: true,
          mapKey: props.mapKey,
          playInterval: props.playInterval,
          selectedDate: selectedDate.value,
          'onUpdate:selectedDate': (date: Date) => (selectedDate.value = date),
          doFollowNow: doFollowNow.value,
          'onUpdate:doFollowNow': (value: boolean) =>
            (doFollowNow.value = value),
          requestedDate: requestedDate.value,
          'onUpdate:requestedDate': (date?: Date) =>
            (requestedDate.value = date),
        }),
        h('output', { 'data-testid': 'following' }, String(doFollowNow.value)),
      ])
  },
})

/**
 * A made-up forecast of a day, with now between two steps: the marks, the text
 * about the data and the strip of highest values
 */
export const Marks = defineComponent({
  props: {
    width: { type: Number, default: 900 },
    /** The hour of T0 and of now, from the first step */
    runHour: { type: Number, default: 2 },
    nowHour: { type: Number, default: 6.5 },
    thisYear: { type: Boolean, default: false },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    const previousLocale = i18n.global.locale.value
    void setI18nLanguage(i18n, props.locale)
    onUnmounted(() => void setI18nLanguage(i18n, previousLocale))

    const year = props.thisYear ? new Date().getFullYear() : 2025
    const start = Date.UTC(year, 2, 10)
    const storyDates = Array.from(
      { length: 25 },
      (_, i) => new Date(start + i * HOUR_MS),
    )
    const values = storyDates.map((x, i) => ({ x, y: i, flag: '0' as const }))
    const colourScale = {
      colourMap: [
        { lowerValue: 0, color: '#addfff', label: '0' },
        { lowerValue: 24, color: '#0000ff', label: '24' },
      ],
      useGradients: true,
      unit: 'mm',
    } as ColourScale
    // The marks take the time of the system
    systemTimeAuthority.setFallbackRunningNow(
      new Date(start + props.nowHour * HOUR_MS),
    )
    return () =>
      h('div', { style: `padding-top: 120px; width: ${props.width}px` }, [
        h(
          DateTimeSlider,
          {
            dates: storyDates,
            selectedDate: storyDates[6],
            doFollowNow: false,
            runStart: new Date(start + props.runHour * HOUR_MS),
            dataInfo: [
              'Forecast · T0 26 Dec 19:00 · 14 h old',
              'T0 26 Dec 19:00 · 14 h old',
              'T0 19:00 · 14 h',
            ],
          },
          {
            'below-track': () =>
              h(DateTimeSliderValues, {
                values,
                colourScale,
                selectedDate: storyDates[6],
                allMembers: true,
                height: '6px',
                style: 'margin-top: -7px',
              }),
          },
        ),
      ])
  },
})

/**
 * A slider that follows now, on made-up days: now is between two steps. The
 * step that is shown is the nearest one.
 */
export const FollowingNow = defineComponent({
  props: {
    width: { type: Number, default: 900 },
    /** ISO time of now when the story opens */
    now: { type: String, default: '2026-12-27T08:32:00.000Z' },
    stepMinutes: { type: Number, default: 60 },
    /** ISO time of the last step; by default the steps go on for days */
    until: { type: String, default: '' },
    /** A time that FEWS specifies, which is then followed */
    specified: { type: String, default: '' },
    withDataInfo: { type: Boolean, default: false },
    /** The map shows its kept picture B */
    isOtherShown: { type: Boolean, default: false },
    theme: {
      type: String as PropType<'light' | 'dark'>,
      default: 'light',
    },
  },
  setup(props) {
    systemTimeAuthority.setFallbackRunningNow(new Date(props.now))
    const start = Date.UTC(2026, 11, 26)
    const storyDates = computed(() => {
      const step = props.stepMinutes * 60_000
      const end = props.until
        ? Date.parse(props.until) + 1
        : start + 3 * 24 * 3_600_000
      return Array.from(
        { length: Math.ceil((end - start) / step) },
        (_, i) => new Date(start + i * step),
      )
    })
    const selectedDate = ref<Date>()
    const doFollowNow = ref(true)
    return () =>
      h(UiThemeProvider, { theme: props.theme, withBackground: true }, () =>
        h('div', { style: `padding-top: 120px; width: ${props.width}px` }, [
          h(DateTimeSlider, {
            dates: storyDates.value,
            now: props.specified ? new Date(props.specified) : undefined,
            selectedDate: selectedDate.value,
            'onUpdate:selectedDate': (date: Date) =>
              (selectedDate.value = date),
            doFollowNow: doFollowNow.value,
            'onUpdate:doFollowNow': (value: boolean) =>
              (doFollowNow.value = value),
            isCompared: props.isOtherShown,
            isOtherShown: props.isOtherShown,
            dataInfo: props.withDataInfo
              ? [
                  'Forecast · T0 26 Dec 19:00 · 14 h old',
                  'T0 26 Dec 19:00 · 14 h old',
                  'T0 19:00 · 14 h',
                ]
              : [],
          }),
          h(
            'output',
            { 'data-testid': 'selected' },
            selectedDate.value?.toISOString(),
          ),
        ]),
      )
  },
})
