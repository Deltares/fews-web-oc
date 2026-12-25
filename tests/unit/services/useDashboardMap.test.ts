// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import {
  provideDashboardMap,
  useDashboardMapNodeId,
  useRegisterDashboardMap,
} from '@/services/useDashboardMap'

function mount(isDashboard: boolean) {
  const hasMap = ref(false)
  const nodeId = ref<string | undefined>('estuary')
  const MapPanel = defineComponent({
    setup() {
      useRegisterDashboardMap(nodeId)
      return () => null
    },
  })
  const ReportPanel = defineComponent({
    setup() {
      const mapNodeId = useDashboardMapNodeId()
      return () => mapNodeId.value ?? 'none'
    },
  })
  const app = createApp({
    setup() {
      if (isDashboard) provideDashboardMap()
      return () => [h(ReportPanel), hasMap.value ? h(MapPanel) : null]
    },
  })
  const host = document.createElement('div')
  app.mount(host)
  return { app, host, hasMap, nodeId }
}

describe('useDashboardMap', () => {
  it('finds the map that is in the dashboard now', async () => {
    const { app, host, hasMap, nodeId } = mount(true)
    expect(host.textContent).toBe('none')

    hasMap.value = true
    await nextTick()
    expect(host.textContent).toBe('estuary')

    nodeId.value = 'coast'
    await nextTick()
    expect(host.textContent).toBe('coast')

    hasMap.value = false
    await nextTick()
    expect(host.textContent).toBe('none')
    app.unmount()
  })

  it('finds no map outside a dashboard', async () => {
    const { app, host, hasMap } = mount(false)
    hasMap.value = true
    await nextTick()
    expect(host.textContent).toBe('none')
    app.unmount()
  })
})
