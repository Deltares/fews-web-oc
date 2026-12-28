// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { type App, createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import type { WebOCDashboardGroup } from '@deltares/fews-pi-requests'
import DashboardGroup from '@/components/dashboard/DashboardGroup.vue'
import { useUnsavedWork } from '@/services/useUnsavedWork'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import en from '@/locales/en.json'

vi.mock('@/services/useComponentSettings', () => ({
  // isReady: the panel waits for it before it shows its corner buttons
  useComponentSettings: () => ({
    componentSettings: ref({}),
    isReady: ref(true),
  }),
}))

// The panels: a schematic with actions, a report and a map. The report, and
// the window of the map with a location, can have edits.
vi.mock('@/lib/topology/dashboard', () => {
  const Work = defineComponent({
    props: ['name'],
    setup(props) {
      const isEdited = ref(false)
      useUnsavedWork(
        () => isEdited.value,
        () => (isEdited.value = false),
      )
      return () =>
        h(
          'button',
          { onClick: () => (isEdited.value = true) },
          `${isEdited.value ? 'edited' : 'edit'} ${props.name}`,
        )
    },
  })
  const button = (label: string, onClick: () => void) =>
    h('button', { onClick }, label)
  return {
    componentTypeToComponentMap: {
      'schematic-status-display': defineComponent({
        inheritAttrs: false,
        emits: ['dashboardAction', 'navigate'],
        setup: (_, { emit }) => {
          const act = (action: object) => () =>
            emit('dashboardAction', { type: 'WEBOC_DASHBOARD', ...action })
          return () => [
            button('swap', act({ actionId: 'swap' })),
            button('other', act({ actionId: 'other' })),
            button('locate', act({ map: { locationId: 'c' } })),
          ]
        },
      }),
      'dynamic-report-display': defineComponent({
        inheritAttrs: false,
        setup: () => () => h('section', h(Work, { name: 'report' })),
      }),
      'embed-url': defineComponent({
        inheritAttrs: false,
        setup: () => () => h('p', 'embedded page'),
      }),
      map: defineComponent({
        inheritAttrs: false,
        props: ['locationIds', 'layerName'],
        emits: ['navigate'],
        setup: (props, { emit }) => {
          const go = (name: string, params?: object) => () =>
            emit('navigate', { name, params })
          return () => [
            button(
              'open',
              go('SpatialDisplayWithLocation', { locationIds: 'a' }),
            ),
            button('close', go('SpatialDisplay')),
            button(
              'layer',
              go('SpatialDisplayWithLocation', {
                locationIds: 'a',
                layerName: 'waves',
              }),
            ),
            h('p', `layer ${props.layerName}`),
            props.locationIds ? h(Work, { name: 'window' }) : null,
          ]
        },
      }),
    },
    getComponentPropsForNode: async (
      _component: string,
      _node: unknown,
      routeParams: object,
    ) => routeParams,
  }
})

const group = {
  elements: [
    { items: [{ component: 'schematic-status-display' }] },
    {
      items: [
        { component: 'dynamic-report-display', actionIds: [] },
        { component: 'embed-url', actionIds: ['swap'] },
      ],
    },
    { items: [{ component: 'map' }] },
  ],
} as unknown as WebOCDashboardGroup

describe('edits in the panels of a dashboard', () => {
  let app: App
  let container: HTMLElement

  async function flush() {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }

  const find = (label: string) =>
    Array.from(document.querySelectorAll('button')).findLast(
      (button) => button.textContent?.trim() === label,
    )

  async function click(label: string) {
    const button = find(label)
    expect(button, label).toBeDefined()
    button!.click()
    await flush()
  }

  const isAsked = () =>
    !!document.body.textContent?.includes(en.dynamicReport.discardWarning)

  beforeEach(async () => {
    await setI18nLanguage(i18n, 'en-GB')
    container = document.createElement('div')
    document.body.appendChild(container)
    app = createApp({ render: () => h(DashboardGroup, { group }) })
    app.use(createPinia())
    app.use(i18n)
    app.mount(container)
    await flush()
  })

  afterEach(() => {
    app.unmount()
    container.remove()
  })

  it('asks before an action replaces a report with edits', async () => {
    await click('edit report')
    await click('swap')
    expect(isAsked()).toBe(true)
    await click(en.common.cancel)
    expect(find('edited report')).toBeDefined()
    expect(container.textContent).not.toContain('embedded page')

    await click('swap')
    await click(en.dynamicReport.discardChanges)
    expect(find('edited report')).toBeUndefined()
    expect(container.textContent).toContain('embedded page')
  })

  it('does not ask without edits, or when the report stays', async () => {
    await click('edit report')
    await click('other')
    expect(isAsked()).toBe(false)
    expect(find('edited report')).toBeDefined()
  })

  it('replaces a report without edits at once, also back to the first item', async () => {
    await click('swap')
    expect(isAsked()).toBe(false)
    expect(container.textContent).toContain('embedded page')
    await click('locate')
    expect(find('edit report')).toBeDefined()
  })

  it('asks before the window with a report with edits closes', async () => {
    await click('open')
    await click('edit window')
    // Another layer keeps the window
    await click('layer')
    expect(isAsked()).toBe(false)
    expect(container.textContent).toContain('layer waves')

    await click('close')
    expect(isAsked()).toBe(true)
    await click(en.common.cancel)
    expect(find('edited window')).toBeDefined()

    await click('close')
    await click(en.dynamicReport.discardChanges)
    expect(find('edited window')).toBeUndefined()
    expect(find('edit window')).toBeUndefined()
  })

  it('asks before an action moves a window with edits to another location', async () => {
    await click('open')
    await click('edit window')
    await click('locate')
    expect(isAsked()).toBe(true)
  })
})
