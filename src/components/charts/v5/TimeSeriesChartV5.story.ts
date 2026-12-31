import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useTimeSeries } from '@/services/useTimeSeries'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import {
  defineComponent,
  h,
  nextTick,
  onUnmounted,
  ref,
  watch,
  watchEffect,
  computed,
  vShow,
  withDirectives,
} from 'vue'
import TimeSeriesChartBrushV5 from './TimeSeriesChartBrushV5.vue'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import TimeSeriesTable from '@/components/table/TimeSeriesTable.vue'
import UiToastRegion from '@/components/ui/toast/UiToastRegion.vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { cssStyleFromFewsLine } from '@/lib/charts/styles'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { createChartHandlersGroup } from '@/services/useChartHandlers'
import { setThemeSetting } from '@/services/useTheme'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useUserSettingsStore } from '@/stores/userSettings'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'

export const SharedElevation = defineComponent({
  props: {
    dataReady: { type: Boolean, default: true },
    reversingProfile: { type: Boolean, default: false },
  },
  setup(props) {
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.verticalProfileChart
    const profiles = [0, 10].map((offset) => {
      const resource = new Series(new SeriesUrlRequest('story', '/profile'))
      resource.data = [
        { x: 1 + offset, y: 0, flag: '0' },
        { x: 2 + offset, y: 50, flag: '0' },
        { x: 3 + offset, y: 100, flag: '0' },
      ]
      const config: ChartConfig = {
        id: `profile-${offset}`,
        title: '',
        xAxis: [{ kind: 'value', domain: [offset, offset + 4] }],
        yAxis: [{ kind: 'value', domain: [0, 100], nice: false, unit: 'm' }],
        series: [
          {
            id: `profile-${offset}`,
            name: 'Profile',
            type: 'line',
            dataResources: [`profile-${offset}`],
            options: {
              x: { key: 'x', axisIndex: 0 },
              y: { key: 'y', axisIndex: 0 },
            },
            unit: 'degC',
            style: { stroke: 'black' },
            visibleInLegend: true,
            visibleInPlot: true,
            visibleInTable: false,
          },
        ],
      }
      return { config, series: { profile: resource } }
    })

    return () => {
      const series = Object.fromEntries(
        profiles.flatMap((profile, index) => {
          if (!props.dataReady) return []
          const resource = new Series(new SeriesUrlRequest('story', '/profile'))
          resource.data =
            props.reversingProfile && index === 0
              ? [
                  { x: 3, y: 0, flag: '0' },
                  { x: 2, y: 25, flag: '0' },
                  { x: 1, y: 50, flag: '0' },
                  { x: 2, y: 100, flag: '0' },
                ]
              : profile.series.profile.data
          return [[`profile-${index * 10}`, resource]]
        }),
      )
      return h(
        'div',
        { style: { display: 'flex', height: '500px', width: '1000px' } },
        profiles.map((profile) =>
          h(TimeSeriesChartV5, {
            config: profile.config,
            series,
            group,
            settings,
            verticalProfile: true,
          }),
        ),
      )
    }
  },
})

export const SharedTimeReset = defineComponent({
  setup() {
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const fullDomain: [Date, Date] = [new Date(0), new Date(10000)]
    const domain = ref<[Date, Date]>()
    const config: ChartConfig = {
      id: 'time',
      title: '',
      xAxis: [{ kind: 'time', domain: fullDomain }],
      series: [],
    }

    function selectDomain(next: [Date, Date]) {
      group.v5!.timeScale.update({
        domain: [next[0].getTime(), next[1].getTime()],
      })
      domain.value = next
    }

    return () =>
      h('div', [
        h('button', { onClick: () => selectDomain(fullDomain) }, 'Select full'),
        h(
          'button',
          { onClick: () => selectDomain([new Date(2000), new Date(8000)]) },
          'Select part',
        ),
        h('output', domain.value ? 'zoomed' : 'following'),
        h(
          'div',
          { style: { display: 'flex', height: '500px', width: '1000px' } },
          [0, 1].map(() =>
            h(TimeSeriesChartV5, {
              config,
              series: {},
              group,
              settings,
              domain: domain.value,
              'onUpdate:domain': (next: [Date, Date] | undefined) => {
                domain.value = next
              },
            }),
          ),
        ),
      ])
  },
})

/** Two displays, the first with a chart that the chart engine cannot show. */
export const FailingChart = defineComponent({
  setup() {
    const settings = getDefaultSettings().charts.timeSeriesChart
    const resource = new Series(new SeriesUrlRequest('story', '/status'))
    resource.data = [
      { x: new Date(0), y: 1, flag: '0' },
      { x: new Date(10000), y: 2, flag: '0' },
    ]
    const chart = (id: string, kind: 'band' | 'value'): ChartConfig => ({
      id,
      title: '',
      xAxis: [{ kind: 'time' }],
      yAxis: [{ kind }],
      series: [
        {
          id,
          name: id,
          type: kind === 'band' ? 'horizontalColorCode' : 'line',
          dataResources: ['status'],
          unit: '',
          options: {
            x: { key: 'x', axisIndex: 0 },
            y: { key: 'y', axisIndex: 0 },
          },
          style: { stroke: 'black' },
          visibleInLegend: true,
          visibleInPlot: true,
          visibleInTable: false,
        },
      ],
    })
    const displays = [
      [chart('categorical', 'band'), chart('first', 'value')],
      [chart('second', 'value'), chart('third', 'value')],
    ]
    const display = ref(0)

    async function switchBriefly() {
      display.value = 1 - display.value
      await nextTick()
      display.value = 1 - display.value
    }

    return () =>
      h('div', [
        h(
          'button',
          { onClick: () => (display.value = 1 - display.value) },
          'Open other display',
        ),
        h('button', { onClick: switchBriefly }, 'Switch within one frame'),
        h('output', `display ${display.value + 1}`),
        h(
          'div',
          { style: { display: 'flex', height: '500px', width: '1000px' } },
          // No keys, so the charts are reused like when opening another node
          displays[display.value].map((config) => {
            const series = { status: resource }
            return h(
              TimeSeriesChartV5,
              { config, series, settings },
              {
                brush: () =>
                  h(TimeSeriesChartBrushV5, {
                    config,
                    series,
                    settings,
                    fullDomain: [new Date(0), new Date(10000)],
                  }),
              },
            )
          }),
        ),
      ])
  },
})

const HOUR = 3_600_000
const REVIEW_START = Date.UTC(2026, 11, 20, 0, 0)
const REVIEW_END = Date.UTC(2026, 11, 27, 18, 0)
const REVIEW_T0 = Date.UTC(2026, 11, 24, 1, 0)

function makeWaveSeries(
  from: number,
  hours: number,
  phase: number,
  amplitude = 0.85,
  offset = 0.25,
  gapRange?: [number, number],
) {
  const resource = new Series(new SeriesUrlRequest('story', '/wave'))
  resource.data = Array.from({ length: hours }, (_, hour) => {
    const inGap =
      gapRange !== undefined && hour >= gapRange[0] && hour <= gapRange[1]
    return {
      x: new Date(from + hour * HOUR),
      y: inGap
        ? null
        : Number(
            (
              Math.sin((hour + phase) * 0.52) * amplitude +
              Math.cos((hour + phase) * 0.14) * 0.35 +
              offset
            ).toFixed(2),
          ),
      flag: '0',
    }
  })
  return resource
}

function makeLineSeries(id: string, name: string, stroke: string, unit = 'm') {
  return {
    id,
    name,
    type: 'line' as const,
    dataResources: [id],
    options: {
      x: { key: 'x', axisIndex: 0 },
      y: { key: 'y', axisIndex: 0 },
    },
    unit,
    style: { stroke, 'stroke-width': '1.5' },
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
  }
}

export function useStoryEnvironment(props: {
  theme: string
  locale?: string
  timeZone?: string
  colorContrast?: string
}) {
  const userSettings = useUserSettingsStore()
  const previousContrast = userSettings.get('charts.colorContrast')?.value
  const previousLocale = i18n.global.locale.value

  watchEffect(() => {
    setThemeSetting(props.theme === 'dark' ? 'dark' : 'light')
  })

  watch(
    () => props.timeZone,
    (zone) => {
      setDisplayTimeZone(zone ?? 'UTC')
    },
    { immediate: true },
  )

  watch(
    () => props.locale,
    (nextLocale) => {
      if (nextLocale) {
        void setI18nLanguage(i18n, nextLocale)
      }
    },
    { immediate: true },
  )

  watch(
    () => props.colorContrast,
    (contrast) => {
      if (!contrast) return
      const setting = userSettings.get('charts.colorContrast')
      if (setting?.type === 'oneOfMultiple') {
        userSettings.add({ ...setting, value: contrast })
      }
    },
    { immediate: true },
  )

  onUnmounted(() => {
    setThemeSetting('auto')
    setDisplayTimeZone('system')
    if (props.locale && previousLocale !== i18n.global.locale.value) {
      void setI18nLanguage(i18n, previousLocale)
    }
    if (props.colorContrast && previousContrast !== undefined) {
      const setting = userSettings.get('charts.colorContrast')
      if (setting?.type === 'oneOfMultiple') {
        userSettings.add({ ...setting, value: String(previousContrast) })
      }
    }
  })
}

function canvasStyle(theme: string, width: string, height = '430px') {
  return {
    '--canvas-fill': theme === 'dark' ? 'rgb(54, 54, 54)' : '#ffffff',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    width,
    height,
  }
}

/**
 * R1-01 Now line, T0 mark (timeMarkers), R1-03 ended series and R1-04 neutral
 * labels together in light and dark themes.
 */
export const NowAndEnded = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
    /** Hours after T0 for FEWS system time ("Now") */
    nowOffsetHours: { type: Number, default: 18 },
    /** Hours after T0 for the chosen cross-section time */
    selectedOffsetHours: { type: Number, default: 29 },
    withRunMarks: { type: Boolean, default: true },
    withBrush: { type: Boolean, default: false },
    withGapSeries: { type: Boolean, default: false },
    secondChart: { type: Boolean, default: false },
    verticalProfile: { type: Boolean, default: false },
    locale: { type: String, default: 'en-GB' },
    timeZone: { type: String, default: 'UTC' },
    colorContrast: { type: String, default: 'auto' },
    /** False leaves the system time to the store, as in the app */
    fixedSystemTime: { type: Boolean, default: true },
  },
  setup(props) {
    useStoryEnvironment(props)
    // Before the store, which asks for the system time when it is created
    if (!props.fixedSystemTime) {
      configManager.update({
        VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
      })
    }
    const systemTimeStore = useSystemTimeStore()
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const chartRef = ref<InstanceType<typeof TimeSeriesChartV5> | null>(null)

    const syncFewsClock = (hoursAfterT0: number) => {
      if (!props.fixedSystemTime) return
      const fewsNow = new Date(REVIEW_T0 + hoursAfterT0 * HOUR)
      systemTimeAuthority.setFallbackRunningNow(fewsNow)
      systemTimeStore.systemTime = fewsNow
      systemTimeStore.hasServerTime = true
    }

    watch(() => props.nowOffsetHours, syncFewsClock, { immediate: true })

    const baseSeries = [
      makeLineSeries(
        'outfall-forecast',
        'H North Pier [1] Forecast',
        '#000080',
      ),
      makeLineSeries('intake-forecast', 'H South Pier [1] Forecast', '#8e63b5'),
      makeLineSeries(
        'outfall-hindcast',
        'H North Pier [1] Hindcast',
        '#b71c1c',
      ),
      makeLineSeries('intake-hindcast', 'H South Pier [1] Hindcast', '#1e88e5'),
    ]
    const gapSeries = makeLineSeries('gauge-gap', 'H Harbour Gauge', '#2e7d32')

    const resources: Record<string, Series> = {
      'outfall-forecast': makeWaveSeries(REVIEW_T0, 52, 1, 1.1, 0.35),
      'intake-forecast': makeWaveSeries(REVIEW_T0, 52, 1.05, 1.12, 0.37),
      'outfall-hindcast': makeWaveSeries(REVIEW_START, 98, 0, 0.8, 0.15),
      'intake-hindcast': makeWaveSeries(REVIEW_START, 98, 0, 0.8, 0.15),
      'gauge-gap': makeWaveSeries(REVIEW_START, 140, 2, 0.6, 0.4, [110, 130]),
    }

    const fullDomain: [Date, Date] = [
      new Date(REVIEW_START),
      new Date(REVIEW_END),
    ]

    return () => {
      const seriesList = props.withGapSeries
        ? [...baseSeries, gapSeries]
        : baseSeries
      const config: ChartConfig = {
        id: 'harbour-levels',
        title: '',
        xAxis: [
          {
            kind: props.verticalProfile ? 'value' : 'time',
            domain: props.verticalProfile ? [0, 10] : fullDomain,
          },
        ],
        yAxis: [{ kind: 'value', label: 'Water level', unit: 'm' }],
        series: seriesList,
      }
      const runMarks: ChartRunMark[] = props.withRunMarks
        ? [{ id: 'run-1', time: new Date(REVIEW_T0), label: 'T0' }]
        : []
      const highlightTime = props.verticalProfile
        ? undefined
        : new Date(REVIEW_T0 + props.selectedOffsetHours * HOUR)

      const renderChart = (id: string, isPrimary: boolean) =>
        h(
          TimeSeriesChartV5,
          {
            ref: isPrimary ? chartRef : undefined,
            config: { ...config, id },
            series: resources,
            group,
            settings,
            highlightTime,
            runMarks,
            verticalProfile: props.verticalProfile,
          },
          props.withBrush && isPrimary
            ? {
                brush: () =>
                  h(TimeSeriesChartBrushV5, {
                    config: { ...config, id: `${id}-brush` },
                    series: resources,
                    settings,
                    fullDomain,
                    group,
                  }),
              }
            : undefined,
        )

      return frame(props as FrameProps, () =>
        h(
          'div',
          {
            style: canvasStyle(
              props.theme,
              props.width,
              props.secondChart ? '700px' : '430px',
            ),
          },
          [
            renderChart('harbour-levels-1', true),
            ...(props.secondChart
              ? [renderChart('harbour-levels-2', false)]
              : []),
          ],
        ),
      )
    }
  },
})

/**
 * R1-04 Dark theme contrast with many series, showing chart lines, legend
 * swatches, neutral cross-section labels and table header accents together.
 */
export const DarkContrastManySeries = defineComponent({
  props: {
    ...frameProps,
    theme: { type: String, default: 'dark' },
    width: { type: String, default: '780px' },
    colorContrast: { type: String, default: 'auto' },
    showTable: { type: Boolean, default: true },
    /** The first series has the FEWS default colour, the second is black */
    defaultColors: { type: Boolean, default: false },
  },
  setup(props) {
    useStoryEnvironment(props)
    const systemTimeStore = useSystemTimeStore()
    const fewsNow = new Date(REVIEW_T0 + 18 * HOUR)
    systemTimeAuthority.setFallbackRunningNow(fewsNow)
    systemTimeStore.systemTime = fewsNow
    systemTimeStore.hasServerTime = true

    const group = createChartHandlersGroup()
    const defaultSettings = getDefaultSettings().charts
    const seriesSpecs = [
      [
        'wq-1',
        'Quality North Basin [1] Forecast',
        '#000080',
        REVIEW_T0,
        52,
        0.2,
      ],
      [
        'wq-2',
        'Quality South Basin [1] Forecast',
        '#4b0082',
        REVIEW_T0,
        52,
        0.9,
      ],
      ['wq-3', 'Quality East Quay [1] Forecast', '#8b0000', REVIEW_T0, 52, 1.6],
      ['wq-4', 'Quality West Quay [1] Forecast', '#006400', REVIEW_T0, 52, 2.3],
      [
        'wq-5',
        'Quality North Basin [1] Hindcast',
        '#191970',
        REVIEW_START,
        98,
        0.4,
      ],
      [
        'wq-6',
        'Quality South Basin [1] Hindcast',
        '#2e7d32',
        REVIEW_START,
        98,
        1.1,
      ],
      [
        'wq-7',
        'Quality East Quay [1] Hindcast',
        '#1565c0',
        REVIEW_START,
        98,
        1.8,
      ],
      [
        'wq-8',
        'Quality West Quay [1] Hindcast',
        '#6a1b9a',
        REVIEW_START,
        98,
        2.5,
      ],
    ] as const

    const resources: Record<string, Series> = {}
    const chartSeries = seriesSpecs.map(
      ([id, name, color, from, hours, phase], index) => {
        const resource = makeWaveSeries(from, hours, phase, 2.2, 5.5)
        resource.header = {
          ...resource.header,
          location: id,
          parameter: 'WQ',
          unit: 'mg/l',
          timeStep: { unit: 'hour' },
        }
        resources[id] = resource
        const series = makeLineSeries(id, name, color, 'mg/l')
        if (props.defaultColors && index < 2) {
          series.style = cssStyleFromFewsLine({
            color: index === 0 ? undefined : '#000000',
          }) as typeof series.style
        }
        return series
      },
    )

    const config: ChartConfig = {
      id: 'water-quality',
      title: '',
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
        },
      ],
      yAxis: [{ kind: 'value', label: 'Water quality index', unit: 'mg/l' }],
      series: chartSeries,
    }
    const highlightTime = new Date(REVIEW_T0 + 19 * HOUR)

    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            style: canvasStyle(
              props.theme,
              props.width,
              props.showTable ? '680px' : '430px',
            ),
          },
          [
            h(
              'div',
              {
                style: {
                  flex: '1 1 420px',
                  minHeight: '360px',
                  display: 'flex',
                },
              },
              h(TimeSeriesChartV5, {
                config,
                series: resources,
                group,
                settings: defaultSettings.timeSeriesChart,
                highlightTime,
                runMarks: [
                  { id: 'run-1', time: new Date(REVIEW_T0), label: 'T0' },
                ],
              }),
            ),
            ...(props.showTable
              ? [
                  h(
                    'div',
                    {
                      style: {
                        height: '220px',
                        minHeight: '180px',
                        display: 'flex',
                      },
                    },
                    h(TimeSeriesTable, {
                      config,
                      series: resources,
                      settings: defaultSettings.timeSeriesTable,
                      selectedDate: highlightTime,
                      isLoading: false,
                    }),
                  ),
                ]
              : []),
          ],
        ),
      )
  },
})

/** Empty series (no data) in light and dark themes with Now and T0. */
export const NoData = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
  },
  setup(props) {
    useStoryEnvironment(props)
    const systemTimeStore = useSystemTimeStore()
    const fewsNow = new Date(REVIEW_T0 + 18 * HOUR)
    systemTimeAuthority.setFallbackRunningNow(fewsNow)
    systemTimeStore.systemTime = fewsNow
    systemTimeStore.hasServerTime = true

    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const empty = new Series(new SeriesUrlRequest('story', '/empty'))
    empty.data = []

    const config: ChartConfig = {
      id: 'empty-chart',
      title: '',
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
        },
      ],
      yAxis: [{ kind: 'value', label: 'Discharge', unit: 'm3/s' }],
      series: [
        makeLineSeries('empty', 'Discharge Station A', '#000080', 'm3/s'),
      ],
    }

    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: canvasStyle(props.theme, props.width, '360px') },
          h(TimeSeriesChartV5, {
            config,
            series: { empty },
            group,
            settings,
            highlightTime: new Date(REVIEW_T0 + 24 * HOUR),
            runMarks: [{ id: 'run-1', time: new Date(REVIEW_T0), label: 'T0' }],
          }),
        ),
      )
  },
})

/** A colour that is none, as a FEWS configuration can give, next to a good one */
export const UnusableColor = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
    color: { type: String, default: 'notacolor' },
    colorContrast: { type: String, default: 'auto' },
  },
  setup(props) {
    useStoryEnvironment(props)
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const resources = {
      good: makeWaveSeries(REVIEW_START, 140, 0),
      bad: makeWaveSeries(REVIEW_START, 140, 6),
    }

    return () => {
      const bad = makeLineSeries('bad', 'Unusable colour', '#000000')
      bad.style = cssStyleFromFewsLine({
        color: props.color,
      }) as typeof bad.style
      const config: ChartConfig = {
        id: 'unusable-color',
        title: '',
        xAxis: [
          {
            kind: 'time',
            domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
          },
        ],
        yAxis: [{ kind: 'value', label: 'Water level', unit: 'm' }],
        series: [makeLineSeries('good', 'Good colour', '#1e88e5'), bad],
      }
      return frame(props as FrameProps, () =>
        h(
          'div',
          { style: canvasStyle(props.theme, props.width, '360px') },
          h(TimeSeriesChartV5, {
            config,
            series: resources,
            group,
            settings,
          }),
        ),
      )
    }
  },
})

type LegendPlacement = ChartsSettings['timeSeriesChart']['legend']['placement']

function levelSeries(values: number[], flag: '0' | '6' = '0') {
  const resource = new Series(new SeriesUrlRequest('story', '/level'))
  resource.data = values.map((y, hour) => ({
    x: new Date(Date.UTC(2026, 4, 3, hour * 12)),
    y,
    flag,
  }))
  return resource
}

const statePeriod: [Date, Date] = [
  new Date('2026-05-03T00:00:00Z'),
  new Date('2026-05-22T12:00:00Z'),
]

function levelChart(id: string, kind: 'band' | 'value' = 'value'): ChartConfig {
  return {
    id,
    title: '',
    xAxis: [{ kind: 'time', domain: statePeriod }],
    yAxis: [{ kind, label: 'Water level (m)' }],
    series: [
      {
        id,
        name: `Level ${id}`,
        type: kind === 'band' ? 'horizontalColorCode' : 'line',
        dataResources: [id],
        unit: 'm',
        options: {
          x: { key: 'x', axisIndex: 0 },
          y: { key: 'y', axisIndex: 0 },
        },
        style: { stroke: 'black' },
        visibleInLegend: true,
        visibleInPlot: true,
        visibleInTable: true,
      },
    ],
  }
}

/**
 * Two charts of a panel, or one when `single`, of which the first has a state:
 * `noValues`, `unreliable`, `failed`, `partly` (one of two requests failed),
 * `loading` or `words`
 */
export const ChartStates = defineComponent({
  props: {
    kind: { type: String, default: 'noValues' },
    locale: { type: String, default: 'en-GB' },
    single: { type: Boolean, default: false },
    placement: { type: String, default: 'above chart' },
    width: { type: Number, default: 900 },
    zoomed: { type: Boolean, default: false },
  },
  setup(props) {
    setDisplayTimeZone('UTC')
    void setI18nLanguage(i18n, props.locale)
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    settings.legend.placement = props.placement as LegendPlacement
    const action = ref('')
    const domain = ref<[Date, Date] | undefined>(
      props.zoomed
        ? [new Date('2026-05-04T00:00:00Z'), new Date('2026-05-11T00:00:00Z')]
        : undefined,
    )

    // Beside the panel, so a single chart is its only child
    return () => {
      const first = levelChart(
        'first',
        props.kind === 'words' ? 'band' : 'value',
      )
      const series: Record<string, Series> = {
        second: levelSeries([1, 3, 2, 4]),
      }
      if (props.kind === 'noValues') series.first = levelSeries([])
      if (props.kind === 'unreliable') series.first = levelSeries([1, 2], '6')
      // Words have no number
      if (props.kind === 'words') series.first = levelSeries([Number.NaN])
      if (props.kind === 'partly') {
        series.first = levelSeries([2, 1, 3])
        first.series[0].dataResources.push('other')
      }
      const failed = { failed: ['first'], partly: ['other'] }[
        props.kind as 'failed' | 'partly'
      ]
      const loadStatus = {
        keys: ['first', 'second', 'other'],
        pendingKeys: props.kind === 'loading' ? ['first'] : [],
        dataKeys: {},
        failedKeys: failed ?? [],
        retryingKeys: [],
        retry: (keys: string[]) => (action.value = `retry ${keys.join()}`),
      }

      const panel = h(
        'div',
        {
          style: {
            height: '700px',
            width: `${props.width}px`,
            display: 'flex',
            flexDirection: 'column',
            containerType: 'size',
          },
        },
        [
          ...(props.single ? [first] : [first, levelChart('second')]).map(
            (config) =>
              h(TimeSeriesChartV5, {
                key: config.id,
                config,
                series,
                settings,
                group,
                loadStatus,
                canShowTable: true,
                canMaximize: !props.single,
                stateTitle: config.id === 'first' ? 'Level at a station' : '',
                domain: domain.value,
                'onUpdate:domain': (value: [Date, Date] | undefined) =>
                  (domain.value = value),
                onShowTable: () => (action.value = 'table'),
              }),
          ),
        ],
      )
      return h('div', [
        panel,
        h('output', { 'data-testid': 'action' }, action.value),
        h(
          'button',
          {
            onClick: () =>
              (domain.value = [
                new Date('2026-05-05T00:00:00Z'),
                new Date('2026-05-06T12:00:00Z'),
              ]),
          },
          'Zoom further',
        ),
      ])
    }
  },
})

/**
 * Two charts with their values loaded from the webservice, of the requests
 * `first` and `second`, over a period that can be moved, zoomed and refreshed
 */
export const LiveStates = defineComponent({
  setup() {
    setDisplayTimeZone('UTC')
    provideHostWebserviceContext({
      getBaseUrl: () => `${location.origin}/story-fews`,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref(undefined) })
    const settings = getDefaultSettings().charts.timeSeriesChart
    settings.legend.placement = 'above chart'
    const period = ref(statePeriod)
    const keys = ['first', 'second']
    const domain = ref<[Date, Date]>()
    const place = ref('')
    const requests = computed(() =>
      keys.map((key) => ({
        key,
        request: `timeseries?locationIds=${key}${place.value}`,
      })),
    )
    const { series, loadStatus, requestRefresh } = useTimeSeries(
      requests,
      () => {
        const [startTime, endTime] = domain.value ?? period.value
        return { startTime, endTime }
      },
    )
    const nextDay = (date: Date) => new Date(date.getTime() + 86_400_000)
    const move = () => {
      const [start, end] = period.value
      period.value = [nextDay(start), nextDay(end)]
    }

    return () =>
      h('div', [
        h('button', { onClick: move }, 'Next day'),
        h(
          'button',
          {
            onClick: () =>
              (domain.value = [
                new Date('2026-05-04T00:00:00Z'),
                new Date('2026-05-11T00:00:00Z'),
              ]),
          },
          'Zoom in',
        ),
        h(
          'button',
          { onClick: () => (place.value = '-other') },
          'Other location',
        ),
        h('button', { onClick: () => requestRefresh() }, 'Refresh'),
        h(
          'output',
          { 'data-testid': 'domain' },
          domain.value?.map((date) => date.toISOString()).join(' '),
        ),
        h(
          'div',
          {
            style: {
              height: '700px',
              width: '900px',
              display: 'flex',
              flexDirection: 'column',
              containerType: 'size',
            },
          },
          keys.map((key) =>
            h(TimeSeriesChartV5, {
              key,
              config: {
                ...levelChart(key),
                xAxis: [{ kind: 'time', domain: period.value }],
              },
              series: series.value,
              settings,
              loadStatus: loadStatus.value,
              canMaximize: true,
              domain: domain.value,
              'onUpdate:domain': (value: [Date, Date] | undefined) =>
                (domain.value = value),
            }),
          ),
        ),
      ])
  },
})

interface ChangingChart {
  /** Which series the first chart has */
  names: 'first' | 'other' | 'both' | string[]
  maximized?: 'first' | 'second'
  /** In pixels */
  width: number
  density: FrameProps['density']
  locale: string
}

declare global {
  interface Window {
    changeChart?: (change: Partial<ChangingChart>) => void
  }
}

/**
 * Two charts, of which a test changes the series of the first one, as in the
 * analysis display. The legend of the others needs more rows.
 */
export const ChangingSeries = defineComponent({
  setup() {
    setDisplayTimeZone('UTC')
    provideHostWebserviceContext({
      getBaseUrl: () => `${location.origin}/story-fews`,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref(undefined) })
    const settings = getDefaultSettings().charts.timeSeriesChart
    settings.legend.placement = 'above chart'
    const chart = ref<ChangingChart>({
      names: 'first',
      width: 900,
      density: 'compact',
      locale: 'en-GB',
    })
    window.changeChart = (change) => Object.assign(chart.value, change)
    watch(
      () => chart.value.locale,
      (locale) => void setI18nLanguage(i18n, locale),
      { immediate: true },
    )
    const nameOf = (id: string) => {
      if (id === 'first') return 'First level'
      return id.startsWith('added') ? `Added place ${id.slice(6)} level` : id
    }
    const createLevel = (id: string) => ({
      ...levelChart(id).series[0],
      name: nameOf(id),
    })
    const added = Array.from({ length: 12 }, (_, index) => `added-${index}`)
    const configs = computed(() => {
      const { names } = chart.value
      const keys = Array.isArray(names)
        ? names
        : [
            ...(names === 'other' ? [] : ['first']),
            ...(names === 'first' ? [] : added),
          ]
      return [
        { ...levelChart('first'), series: keys.map(createLevel) },
        levelChart('second'),
      ]
    })
    const requests = computed(() =>
      configs.value.flatMap(({ series }) =>
        series.map(({ id }) => ({
          key: id,
          request: `timeseries?locationIds=${id}`,
        })),
      ),
    )
    const [startTime, endTime] = statePeriod
    const { series, loadStatus } = useTimeSeries(requests, () => ({
      startTime,
      endTime,
    }))

    return () => {
      const { density, width, maximized } = chart.value
      return frame({ density }, () =>
        h(
          'div',
          {
            style: {
              height: '700px',
              width: `${width}px`,
              display: 'flex',
              flexDirection: 'column',
              containerType: 'size',
            },
          },
          configs.value.map((config) =>
            withDirectives(
              h(TimeSeriesChartV5, {
                key: config.id,
                config,
                series: series.value,
                settings,
                loadStatus: loadStatus.value,
                canMaximize: true,
                maximized: maximized === config.id,
              }),
              [[vShow, !maximized || maximized === config.id]],
            ),
          ),
        ),
      )
    }
  },
})

/** Values against values, as in a correlation chart */
export const ValueAxis = defineComponent({
  setup() {
    const settings = getDefaultSettings().charts.timeSeriesChart
    settings.legend.placement = 'above chart'
    const points = levelSeries([])
    points.data = [1, 2, 3].map((x) => ({ x, y: 2 * x, flag: '0' }))
    const config = levelChart('points')
    config.xAxis = [{ kind: 'value', label: 'Level upstream' }]
    config.series[0].name = ''
    config.series[0].visibleInLegend = false

    return () =>
      h('div', { style: { height: '400px', display: 'flex' } }, [
        h(TimeSeriesChartV5, { config, series: { points }, settings }),
      ])
  },
})

const LOCATIONS = [
  'Lock at the northern end of the Example canal',
  'Example Harbour',
  'Example Weir',
]

/** A chart with its buttons to copy it or save it as an image */
export const ImageExport = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
    /** Of each chart, in pixels */
    height: { type: Number, default: 460 },
    count: { type: Number, default: 2 },
    rightAxis: { type: Boolean, default: false },
    maximizable: { type: Boolean, default: false },
    failed: { type: Boolean, default: false },
    placement: { type: String, default: 'above chart' },
    charts: { type: Number, default: 1 },
    zoomed: { type: Boolean, default: false },
    /** Hours before the end of the period of T0; Now is 6 hours later */
    t0BeforeEnd: { type: Number, default: 90 },
    /** Every second series is observed: no run */
    observed: { type: Boolean, default: false },
    runCount: { type: Number, default: 1 },
    stacked: { type: Boolean, default: false },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    useStoryEnvironment({
      get theme() {
        return props.theme ?? 'light'
      },
      get locale() {
        return props.locale
      },
      timeZone: 'Europe/Amsterdam',
    })
    const defaults = getDefaultSettings().charts.timeSeriesChart
    const settings = {
      ...defaults,
      legend: {
        ...defaults.legend,
        placement: props.placement as typeof defaults.legend.placement,
      },
    }
    const group = createChartHandlersGroup()
    const t0 = new Date(REVIEW_END - props.t0BeforeEnd * HOUR)
    const now = new Date(t0.getTime() + 6 * HOUR)
    systemTimeAuthority.setFallbackRunningNow(now)
    const systemTimeStore = useSystemTimeStore()
    systemTimeStore.systemTime = now
    systemTimeStore.hasServerTime = true
    const domain: [Date, Date] | undefined = props.zoomed
      ? [new Date(REVIEW_START + 24 * HOUR), new Date(REVIEW_END)]
      : undefined
    /** 0 for an observed series, else the number of its run */
    const runOf = (i: number) =>
      props.observed && i % 2 === 1 ? 0 : (i % props.runCount) + 1
    const runs = Array.from({ length: props.runCount }, (_, i) => ({
      key: `run-${i}`,
      index: i + 1,
      name: ['Example coastal model', 'Example river model'][i % 2],
      t0: new Date(t0.getTime() - i * 24 * HOUR),
    }))
    const forecastLegend = runs
      .map((run) => `${run.name}: [${run.index}]`)
      .join('\n')
    const ids = Array.from({ length: props.count }, (_, i) => `series-${i}`)
    const resources = Object.fromEntries(
      ids.map((id, i) => {
        const resource = makeWaveSeries(REVIEW_START, 186, i * 3, 0.8, i * 0.05)
        resource.header.unit = 'm'
        resource.header.location = LOCATIONS[i % LOCATIONS.length]
        resource.header.forecastDate = runs[runOf(i) - 1]?.t0
        return [id, resource]
      }),
    )
    const colors = ['#1565c0', '#8e24aa', '#2e7d32', '#e65100', '#00838f']
    const config: ChartConfig = {
      id: 'image',
      title: 'Water level',
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
        },
      ],
      yAxis: [
        { kind: 'value', position: 'left', label: 'Water level (m)' },
        ...(props.rightAxis
          ? [
              {
                kind: 'value' as const,
                position: 'right' as const,
                label: 'Discharge (m3/s)',
              },
            ]
          : []),
      ],
      series: ids.map((id, i) => {
        const line = makeLineSeries(
          id,
          runOf(i)
            ? `${LOCATIONS[i % LOCATIONS.length]} water level [${runOf(i)}] forecast ${i + 1}`
            : `${LOCATIONS[i % LOCATIONS.length]} observed water level ${i + 1}`,
          colors[i % colors.length],
        )
        if (props.rightAxis && i === 1) line.options.y.axisIndex = 1
        return props.stacked && i > 0 ? { ...line, type: 'bar' as const } : line
      }),
    }

    return () =>
      frame(
        {
          theme: props.theme as FrameProps['theme'],
          density: props.density as FrameProps['density'],
        },
        () => [
          h(
            'div',
            {
              style: canvasStyle(
                props.theme ?? 'light',
                props.width,
                `${props.charts * props.height}px`,
              ),
            },
            Array.from({ length: props.charts }, () =>
              h(TimeSeriesChartV5, {
                config,
                series: resources,
                group,
                settings,
                domain,
                highlightTime: new Date(REVIEW_T0 + 29 * HOUR),
                forecastLegend,
                runMarks: runs.map((run) => ({
                  id: run.key,
                  time: run.t0,
                  label: runs.length > 1 ? `T0 [${run.index}]` : 'T0',
                })),
                imageActions: true,
                imageTitle: 'Water level at the Example canal',
                imageRuns: runs,
                canMaximize: props.maximizable || props.charts > 1,
                notice: props.failed
                  ? { type: 'error' as const, text: 'Loading failed.' }
                  : undefined,
              }),
            ),
          ),
          h(UiToastRegion),
        ],
      )
  },
})

/**
 * 20 series that never have a value, one that ended after 6 hours and two that
 * have a value each hour until 40 hours, in a period of 48
 */
export const ManyWithoutValue = defineComponent({
  props: frameProps,
  setup(props) {
    setDisplayTimeZone('UTC')
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const start = Date.UTC(2026, 11, 1)
    const hourly = (hours: number) =>
      ({
        header: { unit: 'm' },
        data: Array.from({ length: hours + 1 }, (_, hour) => ({
          x: new Date(start + hour * HOUR),
          y: Math.sin(hour / 6),
          flag: '0',
        })),
      }) as unknown as Series
    const names = [
      ...Array.from({ length: 20 }, (_, index) => `Empty ${index + 1}`),
      'Ended',
      'Level one',
      'Level two',
    ]
    const [template] = levelChart('level').series
    const config: ChartConfig = {
      ...levelChart('level'),
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(start), new Date(start + 48 * HOUR)],
        },
      ],
      series: names.map((name) => ({
        ...template,
        id: name,
        name,
        dataResources: [name],
      })),
    }
    const series: Record<string, Series> = {
      ...Object.fromEntries(names.map((name) => [name, levelSeries([])])),
      Ended: hourly(6),
      'Level one': hourly(40),
      'Level two': hourly(40),
    }
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: { height: '400px', display: 'flex', width: '100%' } },
          [h(TimeSeriesChartV5, { config, series, settings, group })],
        ),
      )
  },
})
