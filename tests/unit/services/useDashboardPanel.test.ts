// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import {
  isSameName,
  namePanels,
  provideDashboardPanel,
  provideDashboardPanels,
  useDashboardPanel,
  type DashboardPanel,
} from '@/services/useDashboardPanel'

describe('namePanels', () => {
  const rivers = { nodeName: 'Rivers', typeName: 'Map', parentName: 'North' }

  it('names a panel after its node, or its type without a node', () => {
    expect(
      namePanels([rivers, { nodeName: 'Coast', typeName: 'Map' }]),
    ).toEqual(['Rivers', 'Coast'])
    expect(namePanels([{ typeName: 'System monitor' }])).toEqual([
      'System monitor',
    ])
  })

  it('adds what the panels show when their names are the same', () => {
    expect(
      namePanels([
        rivers,
        { ...rivers, typeName: 'Charts' },
        { nodeName: 'Coast', typeName: 'Map' },
      ]),
    ).toEqual(['Rivers · Map', 'Rivers · Charts', 'Coast'])
  })

  it('goes by the name that is shown, not by the node', () => {
    // Two nodes with the same name, in other case
    expect(
      namePanels([rivers, { nodeName: 'RIVERS', typeName: 'Charts' }]),
    ).toEqual(['Rivers · Map', 'RIVERS · Charts'])
  })

  it('adds the parent when name and type are the same', () => {
    expect(
      namePanels([
        rivers,
        { ...rivers, parentName: 'South' },
        { ...rivers, typeName: 'Charts' },
      ]),
    ).toEqual([
      'North · Rivers · Map',
      'South · Rivers · Map',
      'Rivers · Charts',
    ])
  })

  it('numbers the panels when all of it is the same', () => {
    expect(namePanels([rivers, rivers, { ...rivers }])).toEqual([
      'North · Rivers · Map 1',
      'North · Rivers · Map 2',
      'North · Rivers · Map 3',
    ])
    expect(
      namePanels([{ typeName: 'Web display' }, { typeName: 'Web display' }]),
    ).toEqual(['Web display 1', 'Web display 2'])
  })
})

describe('isSameName', () => {
  it('ignores case and outer spaces', () => {
    expect(isSameName('Currents', ' currents ')).toBe(true)
    expect(isSameName('Currents', 'Waves')).toBe(false)
  })

  it('is false without a name', () => {
    expect(isSameName(undefined, undefined)).toBe(false)
    expect(isSameName('', '')).toBe(false)
    expect(isSameName('Currents', null)).toBe(false)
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
    props: { id: { type: String, required: true } },
    setup(props) {
      provideDashboardPanel({
        panelId: () => props.id,
        description: { nodeName: 'Rivers', typeName: `Type ${props.id}` },
        headingId: `heading-${props.id}`,
        width: ref(400),
      })
      return () => h(Display, { id: props.id })
    },
  })
  const Dashboard = defineComponent({
    setup() {
      if (withDashboard) restore = provideDashboardPanels().restore
      return () => [
        h(Panel, { id: 'a' }),
        h(Panel, { id: 'b' }),
        h(Display, { id: 'outside' }),
      ]
    },
  })
  const app = createApp(Dashboard)
  app.mount(document.createElement('div'))
  return { found, restore: () => restore(), unmount: () => app.unmount() }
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

  it('names the panels of a dashboard together, and a panel on its own', () => {
    const { found } = mountPanels()
    expect(found.a!.name.value).toBe('Rivers · Type a')
    expect(found.b!.name.value).toBe('Rivers · Type b')

    // Without a dashboard each panel is alone
    const alone = mountPanels(false).found
    expect(alone.a!.name.value).toBe('Rivers')
    alone.a!.toggleEnlarged()
    expect(alone.a!.enlarged.value).toBe(true)
    expect(alone.b!.hidden.value).toBe(false)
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

  it('knows whether a display shows its buttons', () => {
    const panel = mountPanels().found.a!
    expect(panel.hasActions.value).toBe(false)
    const first = panel.registerActions()
    const second = panel.registerActions()
    expect(panel.hasActions.value).toBe(true)
    // A heading is not the buttons
    expect(panel.hasHeading.value).toBe(false)
    first()
    first()
    expect(panel.hasActions.value).toBe(true)
    second()
    expect(panel.hasActions.value).toBe(false)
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
          description: { nodeName: 'Bulletin', typeName: 'Reports' },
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
