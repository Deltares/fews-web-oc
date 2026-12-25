// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import {
  findSharedNodeIds,
  provideDashboardPanel,
  provideDashboardPanels,
  useDashboardPanel,
  type DashboardPanel,
} from '@/services/useDashboardPanel'

describe('findSharedNodeIds', () => {
  it('finds the nodes that more than one panel shows', () => {
    expect(
      findSharedNodeIds([['rivers'], ['rivers'], ['coast'], ['lakes']]),
    ).toEqual(new Set(['rivers']))
  })

  it('counts a panel once, also when several of its items show the node', () => {
    expect(findSharedNodeIds([['rivers', 'rivers'], ['coast']])).toEqual(
      new Set(),
    )
  })

  it('counts the items a panel can change to', () => {
    expect(findSharedNodeIds([['rivers', 'coast'], ['coast']])).toEqual(
      new Set(['coast']),
    )
  })

  it('ignores panels without a node', () => {
    expect(findSharedNodeIds([[undefined], [undefined], []])).toEqual(new Set())
  })
})

/** A dashboard with two panels; `withDashboard` leaves out the dashboard */
function mountPanels(withDashboard = true) {
  const found: Record<string, DashboardPanel | null> = {}
  let restore = () => {}
  const Display = defineComponent({
    props: { id: { type: String, required: true } },
    setup(props) {
      found[props.id] = useDashboardPanel()
      return () => h('div')
    },
  })
  const Panel = defineComponent({
    props: { id: { type: String, default: undefined } },
    setup(props) {
      provideDashboardPanel({
        panelId: () => props.id,
        name: () => `Panel ${props.id}`,
        headingId: `heading-${props.id}`,
        width: ref(400),
      })
      return () => h(Display, { id: props.id ?? 'none' })
    },
  })
  const Dashboard = defineComponent({
    setup() {
      if (withDashboard) restore = provideDashboardPanels(() => []).restore
      return () => [
        h(Panel, { id: 'a' }),
        h(Panel, { id: 'b' }),
        h(Panel),
        h(Display, { id: 'outside' }),
      ]
    },
  })
  createApp(Dashboard).mount(document.createElement('div'))
  return { found, restore: () => restore() }
}

describe('useDashboardPanel', () => {
  it('is null outside a panel', () => {
    expect(mountPanels().found.outside).toBeNull()
  })

  it('enlarges one panel and hides the others', () => {
    const { found } = mountPanels()
    const a = found.a!
    const b = found.b!
    expect([a.enlarged.value, a.hidden.value]).toEqual([false, false])

    a.toggleEnlarged()
    expect([a.enlarged.value, a.hidden.value]).toEqual([true, false])
    expect([b.enlarged.value, b.hidden.value]).toEqual([false, true])

    // Another panel takes over
    b.toggleEnlarged()
    expect([a.enlarged.value, a.hidden.value]).toEqual([false, true])
    expect(b.enlarged.value).toBe(true)

    b.toggleEnlarged()
    expect([a.hidden.value, b.hidden.value, b.enlarged.value]).toEqual([
      false,
      false,
      false,
    ])
  })

  it('restores all panels', () => {
    const { found, restore } = mountPanels()
    found.a!.toggleEnlarged()
    restore()
    expect(found.a!.enlarged.value).toBe(false)
    expect(found.b!.hidden.value).toBe(false)
  })

  it('cannot enlarge a panel without an id or without a dashboard', () => {
    const { found } = mountPanels()
    expect(found.a!.canEnlarge).toBe(true)
    expect(found.none!.canEnlarge).toBe(false)
    found.none!.toggleEnlarged()
    expect(found.a!.hidden.value).toBe(false)

    const alone = mountPanels(false).found.a!
    expect(alone.canEnlarge).toBe(false)
    alone.toggleEnlarged()
    expect(alone.enlarged.value).toBe(false)
  })

  it('knows whether a toolbar shows its heading', async () => {
    const panel = mountPanels().found.a!
    expect(panel.hasHeading.value).toBe(false)
    const first = panel.registerHeading()
    const second = panel.registerHeading()
    await nextTick()
    expect(panel.hasHeading.value).toBe(true)
    first()
    first()
    expect(panel.hasHeading.value).toBe(true)
    second()
    expect(panel.hasHeading.value).toBe(false)
  })
})

describe('the full display of a panel', () => {
  const fullDisplay = {
    component: 'report' as const,
    node: { id: 'bulletin', name: 'Bulletin' },
  }

  function mountPanel(canOpen: boolean, hasFullDisplay: boolean) {
    const opened: string[] = []
    let panel: DashboardPanel | null = null
    const Display = defineComponent({
      setup() {
        panel = useDashboardPanel()
        return () => null
      },
    })
    const Panel = defineComponent({
      setup() {
        provideDashboardPanel({
          panelId: 'a',
          name: 'Bulletin',
          headingId: 'heading',
          width: ref(400),
          fullDisplay: () => (hasFullDisplay ? fullDisplay : undefined),
        })
        return () => h(Display)
      },
    })
    const app = createApp({
      setup() {
        provideDashboardPanels(
          () => [],
          canOpen ? (shown) => opened.push(shown.node.id) : undefined,
        )
        return () => h(Panel)
      },
    })
    app.mount(document.createElement('div'))
    return { panel: panel as DashboardPanel | null, opened }
  }

  it('opens what the panel shows', () => {
    const { panel, opened } = mountPanel(true, true)
    expect(panel?.canOpenFullDisplay.value).toBe(true)
    panel?.openFullDisplay()
    expect(opened).toEqual(['bulletin'])
  })

  it('is not there when the node has no such display', () => {
    const { panel, opened } = mountPanel(true, false)
    expect(panel?.canOpenFullDisplay.value).toBe(false)
    panel?.openFullDisplay()
    expect(opened).toEqual([])
  })

  it('is not there when the dashboard cannot open one', () => {
    const { panel } = mountPanel(false, true)
    expect(panel?.canOpenFullDisplay.value).toBe(false)
  })
})
