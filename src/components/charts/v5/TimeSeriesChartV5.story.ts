import { defineComponent, h, nextTick, ref } from 'vue'
import TimeSeriesChartBrushV5 from './TimeSeriesChartBrushV5.vue'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { createChartHandlersGroup } from '@/services/useChartHandlers'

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
