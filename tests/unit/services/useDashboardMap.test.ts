// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import type { WebOCDashboard } from '@deltares/fews-pi-requests'
import {
  provideDashboardMap,
  useDashboardMapNodeIds,
  useRegisterDashboardMap,
} from '@/services/useDashboardMap'

const map = (topologyNodeId: string) => ({ component: 'map', topologyNodeId })
const dashboard = {
  id: 'dashboard',
  cssTemplate: 'grid.css',
  groups: [
    {
      elements: [
        { gridTemplateArea: 'a', items: [map('estuary'), map('harbour')] },
        { gridTemplateArea: 'b', items: [map('coast')] },
      ],
    },
  ],
} as WebOCDashboard

describe('useDashboardMap', () => {
  let unmount = () => {}
  afterEach(() => unmount())

  const MapPanel = defineComponent({
    props: { nodeId: String },
    setup(props) {
      useRegisterDashboardMap(() => props.nodeId)
      return () => null
    },
  })
  const ReportPanel = defineComponent({
    setup() {
      const nodeIds = useDashboardMapNodeIds()
      return () => nodeIds.value.join()
    },
  })

  function mount(isDashboard = true) {
    const shown = reactive<string[]>([])
    const app = createApp({
      setup() {
        if (isDashboard) provideDashboardMap(dashboard)
        return () => [
          h(ReportPanel),
          ...shown.map((nodeId, index) => h(MapPanel, { nodeId, key: index })),
        ]
      },
    })
    const host = document.createElement('div')
    app.mount(host)
    unmount = () => app.unmount()
    return { host, shown }
  }

  it('finds the maps that are shown now, in the order of the panels', async () => {
    const { host, shown } = mount()
    expect(host.textContent).toBe('')

    shown.push('coast')
    await nextTick()
    expect(host.textContent).toBe('coast')

    // Shown later, but in the first panel
    shown.push('estuary')
    await nextTick()
    expect(host.textContent).toBe('estuary,coast')

    // Another map takes the place of the first
    shown.pop()
    await nextTick()
    expect(host.textContent).toBe('coast')
    shown.push('harbour')
    await nextTick()
    expect(host.textContent).toBe('harbour,coast')
  })

  it('finds no map outside a dashboard', async () => {
    const { host, shown } = mount(false)
    shown.push('estuary')
    await nextTick()
    expect(host.textContent).toBe('')
  })
})
