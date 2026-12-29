import { storyServiceUrl } from '@/components/sidepanel/thresholdsStoryService'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { computed, defineComponent, getCurrentInstance, h, ref } from 'vue'
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Layer } from '@deltares/fews-wms-requests'

import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { useColourScalesStore } from '@/stores/colourScales'
import { useUserSettingsStore } from '@/stores/userSettings'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import SpatialDisplayComponent from './SpatialDisplayComponent.vue'
import 'maplibre-gl/dist/maplibre-gl.css'

// The same worker as the app, see src/main.ts
setWorkerUrl(workerUrl)

const HOUR_MS = 3_600_000
const start = Date.UTC(2025, 2, 1)
const times = Array.from(
  { length: 13 },
  (_, i) => new Date(start + i * HOUR_MS),
)

/** Made-up layers that share one style, each in its own unit */
const layers: Record<
  string,
  { title: string; unit: string; labels: string[]; run?: boolean }
> = {
  rain: { title: 'Rain', unit: 'mm', labels: ['1 day'] },
  snow: { title: 'Snow depth', unit: 'cm', labels: ['to Display Time'] },
  run: {
    title: 'Run total',
    unit: 'mm',
    labels: ['to Display Time'],
    run: true,
  },
}

/** A scale, or classes whose labels are in another unit than the values */
function legend(layer: string, [min, max] = [0, 30]) {
  const entry = (lowerValue: number, color: string, label: string) => ({
    lowerValue,
    color,
    label,
  })
  if (layer === 'snow') {
    return [
      { ...entry(0, '#addfff', '0'), colorSmoothing: false },
      { ...entry(25, '#0000ff', '>= 100'), colorSmoothing: false },
    ]
  }
  return [
    entry(min, '#addfff', String(min)),
    entry(max, '#0000ff', String(max)),
  ]
}

function mockRequests() {
  const asked = ((window as any).storyRequests ??= [] as string[])
  provideHostWebserviceContext({
    getBaseUrl: () => storyServiceUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      input instanceof Request ? input.url : String(input),
      window.location.origin,
    )
    const request = url.searchParams.get('request')?.toLowerCase()
    if (request === 'getlegendgraphic') {
      const layer = url.searchParams.get('layers')!
      const range = url.searchParams.get('colorscalerange')
      asked.push([layer, range].filter(Boolean).join(' '))
      // A test sets this to 'slow', 'failing' or 'none', also without a range
      const mode = (window as any).storyLegend
      if ((range && mode === 'failing') || mode === 'none') {
        return Promise.resolve(new Response('', { status: 500 }))
      }
      if (range && mode === 'slow') {
        return new Promise<Response>((resolve) => {
          ;(window as any).storyAnswer = () =>
            resolve(
              Response.json({
                title: 'Seasonal (max 30)',
                unit: layers[layer].unit,
                legend: legend(
                  layer,
                  range.split(',').map(Number) as [number, number],
                ),
              }),
            )
        })
      }
      return Promise.resolve(
        Response.json({
          title: 'Seasonal (max 30)',
          unit: layers[layer].unit,
          legend: legend(
            layer,
            range?.split(',').map(Number) as [number, number] | undefined,
          ),
        }),
      )
    }
    if (url.pathname.endsWith('/taskruns')) {
      const run = {
        id: 'older',
        current: false,
        status: 'completed fully successful',
        workflowId: 'rain',
        time0: times[0].toISOString(),
        topologyAssociations: { layerIds: Object.keys(layers) },
      }
      return Promise.resolve(Response.json({ taskRuns: [run] }))
    }
    if (url.pathname.toLowerCase().includes('maxvalues')) {
      const events = times.map((time) => ({
        date: time.toISOString().slice(0, 10),
        time: time.toISOString().slice(11, 19),
        value: '40',
        flag: '0',
      }))
      return Promise.resolve(
        Response.json({
          timeSeries: [{ header: { missVal: '-999' }, events }],
        }),
      )
    }
    if (url.pathname.endsWith('/style.json')) {
      return Promise.resolve(
        Response.json({ version: 8, sources: {}, layers: [] }),
      )
    }
    if (request || url.href.startsWith(storyServiceUrl)) {
      return Promise.resolve(Response.json({ layers: [] }))
    }
    return originalFetch(input, init)
  }) as typeof window.fetch
}

const layerProps = {
  layer: { type: String, default: 'rain' },
  /** A map for a picture in a report */
  report: Boolean,
  /** A threshold level is crossed, so icons of the map show it */
  crossed: Boolean,
  /** An older run that the map is asked to show */
  taskRunId: { type: String, default: undefined },
}

const crossedKey: ThresholdKey = {
  levels: [
    {
      id: 'warning',
      name: 'Warning level',
      severity: 1,
      count: 2,
      isCrossed: true,
      isListed: false,
      marks: [{ kindIds: [] }],
    },
  ],
  canSelect: false,
  isLoading: false,
  crossings: [],
  levelOrder: ['warning'],
}

const Scenario = defineComponent({
  props: layerProps,
  setup(props) {
    mockRequests()
    Object.assign(window, {
      storyStore: useColourScalesStore(),
      storySettings: useUserSettingsStore(),
    })
    const capabilities = computed(() => {
      const { title, labels, run } = layers[props.layer]
      return {
        name: props.layer,
        title,
        styles: [{ name: 'seasonal', title: 'Seasonal' }],
        aggregation: [{ aggregationType: 'Accumulation', labels }],
        keywordList: run
          ? [{ forecastTime: times[0].toISOString() }]
          : undefined,
      } as unknown as Layer
    })
    return () =>
      h(
        'div',
        { style: 'height: 600px; display: flex; flex-direction: column' },
        [
          h(SpatialDisplayComponent, {
            layerName: props.layer,
            layerCapabilities: capabilities.value,
            times,
            geojson: { type: 'FeatureCollection', features: [] },
            thresholdKey: props.crossed ? crossedKey : undefined,
            taskRunId: props.taskRunId,
            settings: getDefaultSettings().map,
            independentContext: props.report,
          }),
        ],
      )
  },
})

/** The map of one of the layers; SpatialDisplayComponent reads the route */
export const Layers = defineComponent({
  props: layerProps,
  setup(props) {
    const app = getCurrentInstance()!.appContext.app
    if (!app.config.globalProperties.$router) {
      app.use(
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/', component: { render: () => null } }],
        }),
      )
    }
    return () => h(Scenario, { ...props })
  },
})
