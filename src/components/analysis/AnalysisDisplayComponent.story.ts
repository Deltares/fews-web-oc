import type { DataAnalysisDisplayElement } from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { defineAsyncComponent, defineComponent, h, ref, shallowRef } from 'vue'
import type { Chart, Collection } from '@/lib/analysis'
import { configManager } from '@/services/application-config'

const config = {
  id: 'story-analysis',
  filters: [
    { id: 'rivers', name: 'Rivers' },
    { id: 'coast', name: 'Coast' },
  ],
  selectionPanel: {
    parameterSelection: {},
    moduleInstanceSelection: { enabled: true },
    locationSelection: {},
    locationAttributeSelection: { enabled: false, attributes: [] },
  },
  toolBoxes: {
    correlation: { enabled: true },
    resampling: { enabled: true },
    toolboxWorkflows: [],
  },
} as unknown as DataAnalysisDisplayElement

/** A chart of one series, which the analysis tools work on */
const filterChart = {
  id: 'levels',
  title: 'Water level at the gauges of the northern rivers',
  type: 'filter',
  requests: [{ key: 'levels', request: 'timeseries?filterId=rivers' }],
  subplot: {
    items: [
      {
        type: 'line',
        request: 'levels',
        legend: 'Water level North gauge observed',
        color: '#1e88e5',
        lineStyle: 'solid',
        visibleInLegend: true,
        visibleInPlot: true,
        visibleInTable: true,
        yAxis: { axisPosition: 'left', axisLabel: 'Water level' },
      },
    ],
  },
} as unknown as Chart

/**
 * Data analysis as tall as the window, without charts yet unless `withChart`.
 * The web service is mocked by the tests, see
 * tests/components/AnalysisDrawer.spec.ts.
 */
export const Default = defineComponent({
  props: { withChart: { type: Boolean, default: false } },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    // Parts of it read the address of the web service when they are imported
    const AnalysisDisplayComponent = defineAsyncComponent(
      () => import('./AnalysisDisplayComponent.vue'),
    )
    const collections = shallowRef<Collection[]>([
      {
        name: 'Story collection',
        charts: props.withChart ? [filterChart] : [],
        settings: {
          startTime: new Date('2025-01-01T00:00:00Z'),
          endTime: new Date('2025-01-02T00:00:00Z'),
          liveUpdate: { enabled: false, daysBeforeNow: 0, daysAfterNow: 0 },
        },
      },
    ])
    return () =>
      h('div', { style: { height: '100vh' } }, [
        h(AnalysisDisplayComponent, {
          config,
          collections: collections.value,
          'onUpdate:collections': (value: Collection[]) => {
            collections.value = value
          },
        }),
      ])
  },
})
