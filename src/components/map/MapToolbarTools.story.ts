import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import '@/styles/layout-framed.css'
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { defineComponent, h, provide, ref, Teleport } from 'vue'
import {
  createMemoryHistory,
  createRouter,
  routeLocationKey,
  routerKey,
} from 'vue-router'
import MapComponent from '@/components/map/MapComponent.vue'
import MapToolsControl from '@/components/map/MapToolsControl.vue'
import MapToolbarTools from '@/components/map/MapToolbarTools.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import { provideLayerOrder } from '@/services/useLayerOrder'
import { useUserSettingsStore } from '@/stores/userSettings'

setWorkerUrl(workerUrl)

const style = {
  version: 8,
  sources: {
    area: {
      type: 'geojson',
      attribution: '<a href="#">© OpenStreetMap contributors</a>',
      data: {
        type: 'Polygon',
        coordinates: [
          [
            [3, 51],
            [7, 51],
            [7, 53],
            [3, 53],
            [3, 51],
          ],
        ],
      },
    },
  },
  layers: [
    { id: 'sea', type: 'background', paint: { 'background-color': '#c9dbe4' } },
    {
      id: 'area',
      type: 'fill',
      source: 'area',
      paint: { 'fill-color': '#e9e8e3' },
    },
  ],
}

/** The map toolbar of the framed layout, with every map tool enabled. */
export const Default = defineComponent({
  props: { width: { type: Number, default: 1000 } },
  setup(props) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { render: () => null } }],
    })
    provide(routerKey, router)
    provide(routeLocationKey, router.currentRoute.value)

    const settings = useUserSettingsStore()
    for (const id of [
      'ui.map.navigationControl',
      'ui.map.geolocationControl',
      'ui.map.measuringTools',
      'ui.map.data-download-tools',
    ]) {
      const setting = settings.get(id)
      if (setting?.type === 'boolean') settings.add({ ...setting, value: true })
    }

    provideLayerOrder(ref([]), ref({}) as never)

    const header = ref<HTMLElement>()
    const docked = ref(false)

    return () =>
      h(
        'div',
        {
          class: 'weboc-layout',
          'data-layout': 'framed',
          'data-density': 'compact',
          style: `width: ${props.width}px; height: 400px; display: flex; flex-direction: column`,
        },
        [
          h('header', {
            ref: header,
            class: 'weboc-pane-header spatial-map-header',
          }),
          h(
            MapComponent,
            {
              mapStyle: style as unknown as string,
              layerName: 'precipitation',
              showAttribution: false,
            },
            () => [
              header.value &&
                h(Teleport, { to: header.value }, [
                  h('div', { class: 'mapcomponent__controls-container' }, [
                    h(ControlChip, null, () =>
                      h(
                        UiButton,
                        { style: 'width: 280px' },
                        () => 'Precipitation radar',
                      ),
                    ),
                  ]),
                ]),
              h(MapToolsControl, { docked: docked.value }),
              header.value &&
                h(MapToolbarTools, {
                  target: header.value,
                  docked: docked.value,
                  'onUpdate:docked': (value: boolean) => (docked.value = value),
                }),
            ],
          ),
        ],
      )
  },
})
