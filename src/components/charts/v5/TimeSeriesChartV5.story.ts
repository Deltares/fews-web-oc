import { defineComponent, h, onUnmounted, ref, watch, watchEffect } from 'vue'
import TimeSeriesChartBrushV5 from './TimeSeriesChartBrushV5.vue'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import TimeSeriesTable from '@/components/table/TimeSeriesTable.vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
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

    return () =>
      h('div', [
        h(
          'button',
          { onClick: () => (display.value = 1 - display.value) },
          'Open other display',
        ),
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

function useStoryEnvironment(props: {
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
  },
  setup(props) {
    useStoryEnvironment(props)
    const systemTimeStore = useSystemTimeStore()
    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const chartRef = ref<InstanceType<typeof TimeSeriesChartV5> | null>(null)

    const syncFewsClock = (hoursAfterT0: number) => {
      const fewsNow = new Date(REVIEW_T0 + hoursAfterT0 * HOUR)
      systemTimeAuthority.setFallbackRunningNow(fewsNow)
      systemTimeStore.systemTime = fewsNow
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
  },
  setup(props) {
    useStoryEnvironment(props)
    const systemTimeStore = useSystemTimeStore()
    const fewsNow = new Date(REVIEW_T0 + 18 * HOUR)
    systemTimeAuthority.setFallbackRunningNow(fewsNow)
    systemTimeStore.systemTime = fewsNow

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
      ([id, name, color, from, hours, phase]) => {
        const resource = makeWaveSeries(from, hours, phase, 2.2, 5.5)
        resource.header = {
          ...resource.header,
          location: id,
          parameter: 'WQ',
          unit: 'mg/l',
          timeStep: { unit: 'hour' },
        }
        resources[id] = resource
        return makeLineSeries(id, name, color, 'mg/l')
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

/** Categorical (horizontal colour code) series alongside a regular chart. */
export const CategoricalSeries = defineComponent({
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

    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    const levelSeries = makeWaveSeries(REVIEW_START, 140, 0, 0.9, 0.5)
    const statusSeries = new Series(new SeriesUrlRequest('story', '/status'))
    statusSeries.data = [
      { x: new Date(REVIEW_START), y: 1, flag: '0' },
      { x: new Date(REVIEW_T0), y: 2, flag: '0' },
      { x: new Date(REVIEW_END), y: 1, flag: '0' },
    ]

    const categoricalConfig: ChartConfig = {
      id: 'status-band',
      title: '',
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
        },
      ],
      yAxis: [{ kind: 'band', label: 'Alert status' }],
      series: [
        {
          id: 'status',
          name: 'Alert level',
          type: 'horizontalColorCode',
          dataResources: ['status'],
          unit: '',
          options: {
            x: { key: 'x', axisIndex: 0 },
            y: { key: 'y', axisIndex: 0 },
          },
          style: { stroke: '#1565c0' },
          visibleInLegend: true,
          visibleInPlot: true,
          visibleInTable: false,
        },
      ],
    }

    const regularConfig: ChartConfig = {
      id: 'level-with-status',
      title: '',
      xAxis: [
        {
          kind: 'time',
          domain: [new Date(REVIEW_START), new Date(REVIEW_END)],
        },
      ],
      yAxis: [{ kind: 'value', label: 'Water level', unit: 'm' }],
      series: [makeLineSeries('level', 'Water level Station A', '#000080')],
    }

    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: canvasStyle(props.theme, props.width, '560px') }, [
          h(TimeSeriesChartV5, {
            config: categoricalConfig,
            series: { status: statusSeries },
            group,
            settings,
            runMarks: [{ id: 'run-1', time: new Date(REVIEW_T0), label: 'T0' }],
          }),
          h(TimeSeriesChartV5, {
            config: regularConfig,
            series: { level: levelSeries },
            group,
            settings,
            highlightTime: new Date(REVIEW_T0 + 24 * HOUR),
            runMarks: [{ id: 'run-1', time: new Date(REVIEW_T0), label: 'T0' }],
          }),
        ]),
      )
  },
})
