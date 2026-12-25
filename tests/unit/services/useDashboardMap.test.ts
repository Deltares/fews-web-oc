// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import type { WebOCDashboard } from '@deltares/fews-pi-requests'
import {
  provideDashboardMap,
  useDashboardMapNodeId,
  useRegisterDashboardMap,
} from '@/services/useDashboardMap'

describe('useDashboardMap', () => {
  it('returns undefined outside a dashboard', () => {
    let observed: string | undefined = 'initial'
    const Probe = defineComponent({
      setup() {
        const mapNodeId = useDashboardMapNodeId()
        return () => {
          observed = mapNodeId.value
          return null
        }
      },
    })
    const app = createApp(Probe)
    app.mount(document.createElement('div'))
    expect(observed).toBeUndefined()
    app.unmount()
  })

  it('reads the configured map panel before mount and tracks mounted map panels dynamically', async () => {
    const dashboard: WebOCDashboard = {
      id: 'dash',
      cssTemplate: 'grid.css',
      groups: [
        {
          elements: [
            {
              gridTemplateArea: 'charts',
              items: [{ component: 'charts', topologyNodeId: 'chart-node' }],
            },
            {
              gridTemplateArea: 'map',
              items: [{ component: 'map', topologyNodeId: 'configured-map' }],
            },
          ],
        },
      ],
    }

    const showMountedMap = ref(false)
    const mountedNodeId = ref<string | undefined>('live-map-1')
    let observed: string | undefined

    const MapPanel = defineComponent({
      setup() {
        useRegisterDashboardMap(mountedNodeId)
        return () => h('div')
      },
    })

    const ReportProbe = defineComponent({
      setup() {
        const mapNodeId = useDashboardMapNodeId()
        return () => {
          observed = mapNodeId.value
          return h('div')
        }
      },
    })

    const Root = defineComponent({
      setup() {
        provideDashboardMap(dashboard)
        return () =>
          h('div', [showMountedMap.value ? h(MapPanel) : null, h(ReportProbe)])
      },
    })

    const app = createApp(Root)
    app.mount(document.createElement('div'))

    expect(observed).toBe('configured-map')

    showMountedMap.value = true
    await nextTick()
    expect(observed).toBe('live-map-1')

    mountedNodeId.value = 'live-map-2'
    await nextTick()
    expect(observed).toBe('live-map-2')

    showMountedMap.value = false
    await nextTick()
    expect(observed).toBeUndefined()

    app.unmount()
  })
})
