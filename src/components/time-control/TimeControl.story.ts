import { defineComponent, h, ref, watch, type PropType } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { TimeSettingsViewPeriodPreset } from '@deltares/fews-pi-requests'
import {
  periodPresetToIntervalItem,
  type Interval,
  type LabeledIntervalItem,
} from '@/lib/TimeControl/interval'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { useHeaderPeriod } from '@/services/usePeriodUse'
import { useAppBarStyle } from '@/components/branding/useAppBarStyle'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import AppBarMenu from '@/layouts/AppBarMenu.vue'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { useTheme, type ThemeName } from '@/services/useTheme'
import { useConfigStore } from '@/stores/config'
import { useSystemTimeStore } from '@/stores/systemTime'
import IntervalSelector from './IntervalSelector.vue'
import TimeControlMenu from './TimeControlMenu.vue'

const presets = [
  { label: 'Last day', start: { days: -1 }, end: { hours: 0 } },
  { label: 'Last week', start: { days: -7 }, end: { hours: 0 } },
] satisfies LabeledIntervalItem[]

function intervalName(interval: Interval): string {
  if (typeof interval === 'string') return interval
  return (interval as { label?: string }).label ?? 'preset'
}

export const Selector = defineComponent({
  props: frameProps,
  setup(props) {
    const interval = ref<Interval>('default')
    const selections = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h(IntervalSelector, {
          items: presets,
          modelValue: interval.value,
          'onUpdate:modelValue': (value: Interval) => (interval.value = value),
          onSelect: () => selections.value++,
          selectedDescription: 'The selected period',
          style: 'max-width: 280px',
        }),
        h(
          'output',
          { 'data-testid': 'interval' },
          intervalName(interval.value),
        ),
        h('output', { 'data-testid': 'selections' }, String(selections.value)),
      ])
  },
})

export const Menu = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; justify-content: flex-end' }, [
          h(TimeControlMenu),
        ]),
      ])
  },
})

const viewPeriodPresets: TimeSettingsViewPeriodPreset[] = [
  { label: 'Last week', unit: 'day', start: '-7', end: '0' },
  { label: 'From last week', unit: 'day', start: '-7' },
  { label: 'Around now', unit: 'day', start: '-2', end: '5' },
  {
    label: 'Hydrological year up to the newest forecast',
    unit: 'day',
    start: '-90',
    end: '0',
  },
]

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** Stands in for a chart: it uses the period, and has one of its own */
const DisplayWithPeriod = defineComponent({
  props: {
    /** Days before and after now; without them the period is not known */
    days: { type: Array as PropType<number[]>, default: undefined },
  },
  setup(props) {
    const now = systemTimeAuthority.now().getTime()
    useHeaderPeriod(true, () =>
      props.days
        ? [
            new Date(now + props.days[0] * DAY),
            new Date(now + props.days[1] * DAY),
          ]
        : undefined,
    )
    return () => null
  },
})

/**
 * The time control in an app bar, without a server: FEWS has the time of this
 * computer and `offsetMinutes`. The tests fix the clock of the computer.
 */
export const Header = defineComponent({
  props: {
    theme: { type: String as PropType<ThemeName>, default: 'light' },
    barColor: { type: String, default: '#17294a' },
    /** The name of a preset, or the days of a custom period */
    preset: { type: String, default: '' },
    days: { type: Array as PropType<string[]>, default: () => [] },
    /** The period of each display that uses the one of the header */
    displays: {
      type: Array as PropType<number[][]>,
      default: () => [[-5, 3]],
    },
    offsetMinutes: { type: Number, default: 0 },
    /** A chart has made the period longer, until the user leaves the node */
    isExtended: Boolean,
    /** The synchronisations fail since so many minutes */
    failedMinutes: { type: Number, default: 0 },
    /** FEWS has never answered */
    isUnanswered: Boolean,
    /** The menu of the app bar on phones in place of the button */
    isPhone: Boolean,
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    void setI18nLanguage(i18n, props.locale)
    useTheme().setSetting(props.theme)
    const store = useSystemTimeStore()
    // For the menu on phones, which asks for the login
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    useConfigStore().general = {
      ...useConfigStore().general,
      timeSettings: { viewPeriodPresets },
    }
    const isReady = ref(false)
    const chart = Symbol('chart')
    // After the store has tried to ask the time itself
    watch(
      () => store.lastSyncAttemptAt,
      (attempt) => {
        if (!attempt || isReady.value) return
        const now = new Date(Date.now() + props.offsetMinutes * MINUTE)
        systemTimeAuthority.setFallbackRunningNow(now)
        store.systemTime = now
        store.hasServerTime = !props.isUnanswered
        const hasFailed = props.isUnanswered || props.failedMinutes > 0
        store.syncError = hasFailed ? 'No answer' : undefined
        store.lastSyncedSystemTime = props.isUnanswered
          ? undefined
          : new Date(now.getTime() - props.failedMinutes * MINUTE)
        const [start, end] = props.days
        const preset = viewPeriodPresets.find(
          ({ label }) => label === props.preset,
        )
        if (start) store.selectDays([start, end])
        else if (preset) {
          store.selectPeriod({ interval: periodPresetToIntervalItem(preset) })
        } else store.selectPeriod({ interval: 'default' })
        if (props.isExtended) {
          store.extendPeriod(chart, ['2026-12-01', '2026-12-27'])
        }
        isReady.value = true
      },
      { immediate: true },
    )

    document.documentElement.style.setProperty(
      '--weboc-app-bar-bg-color',
      props.barColor,
    )
    const appBar = ref()
    const { style } = useAppBarStyle(appBar)
    const isOpen = ref(false)
    return () =>
      h('div', { style: 'min-height: 620px; background: var(--ui-surface)' }, [
        h(
          UiToolbar,
          {
            ref: appBar,
            tag: 'header',
            color: 'transparent',
            class: 'weboc-app-bar',
            style: style.value,
          },
          {
            append: () =>
              isReady.value && [
                h(TimeControlMenu, {
                  noActivator: props.isPhone,
                  open: isOpen.value,
                  'onUpdate:open': (open: boolean) => (isOpen.value = open),
                }),
                props.isPhone &&
                  h(AppBarMenu, {
                    items: [],
                    showTime: true,
                    onOpenTime: () => (isOpen.value = true),
                  }),
              ],
          },
        ),
        isReady.value &&
          props.displays.map((days, index) =>
            h(DisplayWithPeriod, {
              key: index,
              days: days.length ? days : undefined,
            }),
          ),
        h(
          'output',
          { 'data-testid': 'selected' },
          `${intervalName(store.selectedInterval)} ${store.customDays?.join(' ') ?? ''}`,
        ),
        props.isExtended &&
          h(
            'button',
            { onClick: () => store.leaveExtension(chart) },
            'Other node',
          ),
        h(
          'output',
          { 'data-testid': 'window', hidden: true },
          [store.startTime, store.endTime]
            .map((date) => date?.toISOString() ?? '')
            .join(' '),
        ),
        h(
          'output',
          { 'data-testid': 'selections', hidden: true },
          String(store.periodSelectionCount),
        ),
      ])
  },
})

export const Matrix = matrixOf(Selector, Menu)
