// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  ref,
  useTemplateRef,
} from 'vue'
import { createI18n } from 'vue-i18n'
import PanelRowMenu from '@/components/dashboard/PanelRowMenu.vue'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import en from '@/locales/en.json'
import { provideDashboardPanel } from '@/services/useDashboardPanel'
import {
  providePanelRow,
  type PanelRow,
  type PanelRowPart as Part,
} from '@/services/usePanelRow'

const NAME = 64
const BUTTON = 40
const MENU = 30

/**
 * There is no layout in jsdom: the name keeps 64 px, each part that is in the
 * row has 40 px and the menu 30 px. `room` is the width of the row.
 */
let room = 0
let observers: (() => void)[] = []

function getWidth(row: Element): number {
  const isIn = (element: HTMLElement) => !element.dataset.rowPlace
  const parts = [...row.querySelectorAll<HTMLElement>('.panel-row-part')]
  const menu = row.querySelector<HTMLElement>('.panel-row-menu')!
  return NAME + parts.filter(isIn).length * BUTTON + (isIn(menu) ? MENU : 0)
}

beforeEach(() => {
  observers = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        observers.push(callback)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => room,
  )
  HTMLElement.prototype.checkVisibility = function () {
    return !this.closest('[data-row-place]')
  }
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const row = this.closest('[data-panel-row]')
      const right = row && row !== this ? getWidth(row) : room
      return new DOMRect(0, 0, right, 40)
    },
  )
})

let unmount = () => {}
afterEach(() => {
  unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const order: Part[] = ['download', 'mainChoice', 'time', 'fullDisplay']

async function mountRow(isInDashboard = true) {
  let row: PanelRow | null = null
  const stays = ref(false)
  const action = vi.fn()
  const Toolbar = defineComponent(() => {
    row = providePanelRow(useTemplateRef<HTMLElement>('bar'))
    return () =>
      h('div', { ref: 'bar' }, [
        order.map((part) =>
          h(
            PanelRowPart,
            {
              key: part,
              part,
              entries: [{ id: part, name: part, action }],
              stays: part === 'download' && stays.value,
            },
            () => h('button', part),
          ),
        ),
        h('div', { class: 'end' }, [h('button', 'enlarge'), h(PanelRowMenu)]),
      ])
  })
  const Panel = defineComponent(() => {
    if (isInDashboard) {
      provideDashboardPanel({
        panelId: 'panel',
        description: { typeName: 'Map' },
        headingId: 'heading',
        width: ref(300),
      })
    }
    return () => h(Toolbar)
  })
  const app = createApp(Panel)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  const host = document.body.appendChild(document.createElement('div'))
  app.mount(host)
  unmount = () => {
    app.unmount()
    host.remove()
  }
  await nextTick()
  const setRoom = async (next: number) => {
    room = next
    for (const observer of observers) observer()
    await nextTick()
  }
  const inMenu = () => row?.entries.value.map(({ id }) => id)
  const button = (text: string) =>
    [...host.querySelectorAll('button')].find(
      (element) => element.textContent === text,
    )!
  const more = () => host.querySelector<HTMLElement>('.panel-row-menu button')!
  return { host, setRoom, inMenu, button, more, stays, row: () => row }
}

describe('usePanelRow', () => {
  it('has all in the row while it fits, without a menu', async () => {
    const { setRoom, inMenu, host } = await mountRow()
    await setRoom(NAME + 4 * BUTTON)
    expect(inMenu()).toEqual([])
    expect(
      host.querySelector<HTMLElement>('.panel-row-menu')!.dataset.rowPlace,
    ).toBe('menu')
  })

  it('keeps what matters most, in a fixed order', async () => {
    const { setRoom, inMenu } = await mountRow()
    await setRoom(NAME + MENU + 3 * BUTTON)
    expect(inMenu()).toEqual(['fullDisplay'])
    await setRoom(NAME + MENU + 2 * BUTTON)
    expect(inMenu()).toEqual(['download', 'fullDisplay'])
    await setRoom(NAME + MENU)
    expect(inMenu()).toEqual(['mainChoice', 'time', 'download', 'fullDisplay'])
    await setRoom(1000)
    expect(inMenu()).toEqual([])
  })

  it('does not count what always stays', async () => {
    const { setRoom, inMenu, stays } = await mountRow()
    stays.value = true
    await nextTick()
    await setRoom(NAME + MENU + BUTTON)
    expect(inMenu()).toEqual(['mainChoice', 'time', 'fullDisplay'])
  })

  it('takes the focus into the menu and back', async () => {
    const { setRoom, button, more } = await mountRow()
    await setRoom(1000)
    button('time').focus()
    await setRoom(NAME + MENU)
    expect(document.activeElement).toBe(more())
    await setRoom(1000)
    expect(document.activeElement?.textContent).toBe('mainChoice')
  })

  it('is nothing outside a dashboard', async () => {
    const { host, row, setRoom } = await mountRow(false)
    await setRoom(10)
    expect(row()).toBeNull()
    expect(host.querySelector('.panel-row-part, .panel-row-menu')).toBeNull()
    expect(host.querySelectorAll('button')).toHaveLength(5)
  })
})
