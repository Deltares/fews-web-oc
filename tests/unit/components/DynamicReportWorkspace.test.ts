// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  type App,
  createApp,
  defineComponent,
  h,
  nextTick,
  reactive,
} from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import DynamicReportWorkspace from '@/components/reports/DynamicReportWorkspace.vue'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { printDynamicReport } from '@/lib/dynamic-report/print'
import { countDateChangeByHand } from '@/services/useSelectedDate/dateChangesByHand'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import en from '@/locales/en.json'
import { findExportButton, openExportMenu } from './reportExportMenu'

const { downloadBlob } = vi.hoisted(() => ({ downloadBlob: vi.fn() }))

vi.mock('@/lib/download/downloadFiles', () => ({
  clickDownloadBlob: downloadBlob,
}))
vi.mock('@/lib/dynamic-report/print', () => ({
  printDynamicReport: vi.fn(async () => ({ isStyleMissing: false })),
}))
const lastScreenshotDialogProps = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
}))
vi.mock('@/components/reports/dynamic/NodeScreenshotDialog.vue', () => ({
  default: defineComponent({
    props: ['modelValue', 'settings', 'initialNodeId', 'reportTime'],
    setup(props) {
      return () => {
        lastScreenshotDialogProps.current = { ...props }
        return null
      }
    },
  }),
}))
vi.mock('@/components/reports/tiptap/BaseMenu.vue', () => ({
  default: defineComponent({ setup: () => () => null }),
}))
// Types in the editor, or in a value input of the report
vi.mock('@/components/reports/DynamicReportContent.vue', () => ({
  default: defineComponent({
    props: ['html', 'editable', 'initialEditorHtml'],
    emits: ['update', 'styles-loaded'],
    setup(props, { emit, slots }) {
      const type = (html: string) => () => emit('update', html)
      return () =>
        h('div', { class: 'report', 'data-html': props.html }, [
          props.editable
            ? [
                h('button', { onClick: type('<p>typed</p>') }, 'Type'),
                h('button', { onClick: type(UNCHANGED) }, 'Undo'),
              ]
            : slots.node?.({
                node: {
                  key: '0',
                  inputType: 'number',
                  timeSeriesIndex: '0',
                  time: 't',
                  value: '1.5',
                },
              }),
          h('button', { onClick: () => emit('styles-loaded', 1) }, 'Fail'),
        ])
    },
  }),
}))

const UNCHANGED = '<p>report 03:30</p>'
const VALUE_REPORT =
  '<p><span data-input-type="number" data-time-series-index="0" data-time="t">1.5</span></p>'
const texts = en.dynamicReport

async function flush() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve))
  await nextTick()
}

describe('DynamicReportWorkspace', () => {
  let app: App
  let container: HTMLElement

  const initial = () => ({
    html: UNCHANGED,
    displayId: 'forecast',
    locationId: 'a',
    locationName: 'Station A',
    time: '2026-12-25T03:30:00.000Z',
    canEdit: true,
    showExport: true,
  })

  async function mount(
    overrides: Partial<ReturnType<typeof initial>> = {},
    reportCount = 1,
  ) {
    const props = reactive({ ...initial(), ...overrides })
    const Page = defineComponent({
      setup: () => () =>
        Array.from({ length: reportCount }, () =>
          h(DynamicReportWorkspace, {
            ...props,
            settings: getDefaultSettings(),
          }),
        ),
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/node/:id', component: Page },
        {
          path: '/node/:nodeId*/map/:layerName?/location/:locationIds',
          name: 'map',
          component: Page,
        },
        { path: '/other', component: { render: () => h('p', 'other page') } },
      ],
    })
    await router.push('/node/1')
    app = createApp({ render: () => h(RouterView) })
    app.use(router)
    app.use(i18n)
    app.mount(container)
    await flush()
    return { props, router }
  }

  /** The display moves to another time, and then gets the report for it */
  async function moveTo(
    props: ReturnType<typeof initial>,
    time: string,
    { byHand = false } = {},
  ) {
    if (byHand) countDateChangeByHand()
    props.time = `2026-12-25T${time}:00.000Z`
    props.canEdit = false
    await flush()
    props.html = `<p>report ${time}</p>`
    props.canEdit = true
    await flush()
  }

  function findButton(label: string) {
    return Array.from(document.querySelectorAll('button'))
      .filter(
        (button) =>
          button.textContent?.trim() === label ||
          button.getAttribute('aria-label') === label,
      )
      .at(-1)
  }

  async function click(label: string) {
    const button = findButton(label)
    expect(button, label).toBeDefined()
    button!.click()
    await flush()
  }

  async function exportAs(label: string) {
    const items = await openExportMenu(texts.export)
    items.get(label)!.click()
    await flush()
  }

  async function typeText() {
    await click(texts.editReport)
    await click('Type')
  }

  async function typeValue(value: string, { isDone = false } = {}) {
    const input = container.querySelector('input')!
    input.value = value
    input.dispatchEvent(new Event('input'))
    if (isDone) input.dispatchEvent(new Event('blur'))
    await flush()
  }

  const shownHtml = () =>
    container.querySelector<HTMLElement>('.report')?.dataset.html
  const editState = () =>
    container.querySelector('[data-testid="report-edit-state"]')?.textContent
  const notice = () =>
    container.querySelectorAll('output')[0].textContent?.trim()

  beforeEach(async () => {
    vi.stubEnv('TZ', 'UTC')
    await setI18nLanguage(i18n, 'en-GB')
    container = document.createElement('div')
    document.body.appendChild(container)
    downloadBlob.mockReset()
    vi.mocked(printDynamicReport).mockClear()
  })

  afterEach(() => {
    app.unmount()
    container.remove()
    vi.unstubAllEnvs()
  })

  it('does not count opening and closing the editor, or undone text, as an edit', async () => {
    const { props } = await mount()
    await click(texts.editReport)
    expect(editState()).toBeUndefined()
    await click('Type')
    expect(editState()).toContain(texts.edited)
    await click('Undo')
    expect(editState()).toBeUndefined()
    await click(texts.applyEditsReport)

    await moveTo(props, '03:40')
    expect(shownHtml()).toBe('<p>report 03:40</p>')
    expect(notice()).toBe('')
  })

  it('keeps the edited report while the display moves on by itself', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')

    expect(findButton('Type')).toBeDefined()
    expect(editState()).toContain('03:30')
    expect(notice()).toContain('03:40')
    expect(notice()).toContain('03:30')

    await click(texts.applyEditsReport)
    expect(shownHtml()).toContain('typed')
    await moveTo(props, '03:50')
    expect(shownHtml()).toContain('typed')
    expect(notice()).toContain('03:50')
  })

  it('does not swap the report for text typed while the next report loads', async () => {
    const { props } = await mount()
    await click(texts.editReport)
    props.time = '2026-12-25T03:40:00.000Z'
    props.canEdit = false
    await flush()
    await click('Type')
    props.html = '<p>report 03:40</p>'
    props.canEdit = true
    await flush()
    expect(editState()).toContain('03:30')
    expect(notice()).toContain('03:40')
  })

  it('asks again after "Keep edits" only for a change by hand, or when asked', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await click(texts.keepEdits)
    expect(notice()).toBe('')

    await moveTo(props, '03:50')
    expect(notice()).toBe('')
    expect(editState()).toContain('03:30')

    await click(texts.showDisplayMoved)
    expect(notice()).toContain('03:50')
    await click(texts.keepEdits)

    await moveTo(props, '04:00', { byHand: true })
    expect(notice()).toContain('04:00')
    await click(texts.keepEdits)

    props.locationId = 'b'
    props.locationName = 'Station B'
    await flush()
    expect(notice()).toContain('Station A')
    expect(notice()).toContain('Station B')
  })

  it('loads the report of the display with "Discard and update"', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await click(texts.discardAndUpdate)
    expect(shownHtml()).toBe('<p>report 03:40</p>')
    expect(editState()).toBeUndefined()
    expect(notice()).toBe('')
    expect(findButton(texts.editReport)).toBeDefined()
  })

  it('keeps the edits when the display has no report any more', async () => {
    const { props } = await mount()
    await typeText()
    await click(texts.applyEditsReport)
    props.html = ''
    props.canEdit = false
    props.time = '2026-12-25T03:40:00.000Z'
    await flush()
    expect(shownHtml()).toContain('typed')
    await exportAs(texts.saveHtml)
    expect(downloadBlob).toHaveBeenCalledOnce()
  })

  it('discards the edits only after a question', async () => {
    await mount()
    await typeText()
    await click(texts.discardChanges)
    expect(document.body.textContent).toContain(texts.discardWarning)
    await click(en.common.cancel)
    expect(editState()).toContain(texts.edited)

    await click(texts.discardChanges)
    await click(texts.discardChanges)
    expect(shownHtml()).toBe(UNCHANGED)
    expect(editState()).toBeUndefined()
  })

  it('counts a value as an edit only while it differs from the report', async () => {
    const { props } = await mount({ html: VALUE_REPORT })
    await typeValue('2')
    expect(editState()).toContain(texts.edited)
    await typeValue('1.5')
    expect(editState()).toBeUndefined()

    await typeValue('3')
    await moveTo(props, '03:40')
    await exportAs(texts.savePdf)
    expect(vi.mocked(printDynamicReport).mock.calls[0][0]).toContain(
      '>3</span>',
    )
    // The value also gets into the editor
    await click(texts.editReport)
    await click(texts.applyEditsReport)
    expect(shownHtml()).toContain('>3</span>')
    expect(editState()).toContain('03:30')
  })

  it('shows the report of the display when the last value is typed back', async () => {
    const { props } = await mount({ html: VALUE_REPORT })
    await typeValue('2', { isDone: true })
    await moveTo(props, '03:40', { byHand: true })
    await click(texts.keepEdits)

    // The value can pass the original one while typing
    await typeValue('1.5')
    expect(shownHtml()).toBe(VALUE_REPORT)
    expect(editState()).toBe('Report for 25 Dec 2026, 03:30 UTC')
    await typeValue('1.52')
    expect(editState()).toContain(texts.edited)

    await typeValue('1.5', { isDone: true })
    expect(shownHtml()).toBe('<p>report 03:40</p>')
    expect(editState()).toBeUndefined()
    expect(notice()).toBe('')
  })

  it('says which report is in the editor after the text is undone', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await click(texts.keepEdits)
    await click('Undo')
    expect(editState()).toBe('Report for 25 Dec 2026, 03:30 UTC')
    expect(findButton(texts.discardChanges)).toBeUndefined()

    await click(texts.showDisplayMoved)
    expect(notice()).toContain('This report is for 25 Dec 2026, 03:30')
    await click(texts.updateReport)
    expect(shownHtml()).toBe('<p>report 03:40</p>')
    expect(editState()).toBeUndefined()
    expect(notice()).toBe('')
  })

  it('shows the latest report when the editor closes after the text is undone', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await click('Undo')
    await click(texts.applyEditsReport)
    expect(shownHtml()).toBe('<p>report 03:40</p>')
  })

  it('keeps the editor through more steps after the text is undone', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await click('Undo')
    await moveTo(props, '03:50')
    expect(shownHtml()).toBe(UNCHANGED)
    expect(findButton('Undo')).toBeDefined()
    expect(notice()).toContain('03:50')
    await click(texts.applyEditsReport)
    expect(shownHtml()).toBe('<p>report 03:50</p>')
  })

  it('keeps the editor when the text is undone before the first step', async () => {
    const { props } = await mount()
    await typeText()
    await click('Undo')
    await moveTo(props, '03:40')
    expect(shownHtml()).toBe(UNCHANGED)
    expect(editState()).toBe('Report for 25 Dec 2026, 03:30 UTC')
  })

  it('shows the report of another display when the text is undone', async () => {
    const { props } = await mount()
    await typeText()
    await click('Undo')
    props.displayId = 'warnings'
    props.html = '<p>warnings</p>'
    await flush()
    expect(shownHtml()).toBe('<p>warnings</p>')
    expect(notice()).toBe('')
    expect(editState()).toBeUndefined()
  })

  it('keeps the edits when the display is another one', async () => {
    const { props } = await mount()
    await typeText()
    props.displayId = 'warnings'
    props.html = '<p>warnings</p>'
    await flush()
    expect(findButton('Undo')).toBeDefined()
    expect(editState()).toContain(texts.edited)
  })

  it('follows the display in an editor without any typed text', async () => {
    const { props } = await mount()
    await click(texts.editReport)
    await moveTo(props, '03:40')
    expect(shownHtml()).toBe('<p>report 03:40</p>')
  })

  it('keeps the report while a value field has the focus', async () => {
    const { props } = await mount({ html: VALUE_REPORT })
    const input = container.querySelector('input')!
    input.focus()
    await moveTo(props, '03:40')
    expect(shownHtml()).toBe(VALUE_REPORT)
    expect(document.activeElement).toBe(input)
    input.blur()
    await flush()
    expect(shownHtml()).toBe('<p>report 03:40</p>')
    expect(editState()).toBeUndefined()
  })

  it('says that the display moved when the next report has the same content', async () => {
    const { props } = await mount({ html: VALUE_REPORT })
    props.time = '2026-12-25T03:40:00.000Z'
    props.canEdit = false
    await flush()
    await typeValue('2')
    props.canEdit = true
    await flush()
    expect(notice()).toContain('03:40')
    expect(editState()).toContain('03:30')
  })

  it('has no export while the report loads', async () => {
    const { props } = await mount({ canEdit: false })
    expect(findExportButton(texts.export)!.disabled).toBe(true)
    props.canEdit = true
    await flush()
    expect(findExportButton(texts.export)!.disabled).toBe(false)
  })

  it('closes the menu while the page to print is still loading', async () => {
    await mount()
    vi.mocked(printDynamicReport).mockReturnValueOnce(new Promise(() => {}))
    await exportAs(texts.savePdf)
    await vi.waitFor(() =>
      expect(document.querySelector('[role="menuitem"]')).toBeNull(),
    )
    expect(printDynamicReport).toHaveBeenCalledOnce()
  })

  it('exports the edited report with its own time, and it stays not saved to FEWS', async () => {
    const { props } = await mount()
    await typeText()
    await moveTo(props, '03:40')
    await exportAs(texts.saveHtml)
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob),
      'forecast-a-2026-12-25T03_30_00.000Z.html',
    )
    await exportAs(texts.savePdf)
    expect(printDynamicReport).toHaveBeenCalledWith(
      expect.stringContaining('typed'),
      'forecast-a-2026-12-25T03_30_00.000Z',
    )
    expect(editState()).toContain(texts.edited)
  })

  it.each(['/node/2', '/other'])(
    'asks before edits are lost by going to %s',
    async (path) => {
      const { router } = await mount()
      await typeText()

      const cancelled = router.push(path)
      await flush()
      await click(en.common.cancel)
      await cancelled
      expect(router.currentRoute.value.path).toBe('/node/1')
      expect(editState()).toContain(texts.edited)

      const confirmed = router.push(path)
      await flush()
      await click(en.common.leave)
      await confirmed
      expect(router.currentRoute.value.path).toBe(path)
      expect(editState()).toBeUndefined()
    },
  )

  it('asks when going between pages without a name or parameters', async () => {
    const { router } = await mount()
    router.addRoute({
      path: '/report',
      component: router.getRoutes().find(({ path }) => path === '/node/:id')!
        .components!.default,
    })
    await router.push('/report')
    await flush()
    await typeText()
    const navigation = router.push('/other')
    await flush()
    await click(en.common.cancel)
    await navigation
    expect(router.currentRoute.value.path).toBe('/report')
  })

  it('asks once when leaving ends at another node by a redirect', async () => {
    const { router } = await mount()
    router.beforeEach((to) => (to.path === '/other' ? '/node/3' : undefined))
    await typeText()
    const navigation = router.push('/other')
    await flush()
    await click(en.common.leave)
    await navigation
    expect(router.currentRoute.value.path).toBe('/node/3')
    expect(editState()).toBeUndefined()
  })

  it('asks once when two reports on the page have edits', async () => {
    const { router } = await mount({ html: VALUE_REPORT }, 2)
    const inputs = container.querySelectorAll('input')
    expect(inputs).toHaveLength(2)
    inputs.forEach((input) => {
      input.value = '2'
      input.dispatchEvent(new Event('input'))
    })
    await flush()
    const navigation = router.push('/other')
    await flush()
    await click(en.common.leave)
    await navigation
    expect(router.currentRoute.value.path).toBe('/other')
  })

  it('asks for another node or location on a map, not for another layer', async () => {
    const { router } = await mount()
    await router.push('/node/1/map/waves/location/a')
    await flush()
    await typeText()

    // The parameters of a link can have another form than those of the page
    await router.push({
      name: 'map',
      params: { nodeId: ['1'], layerName: 'wind', locationIds: 'a' },
    })
    expect(router.currentRoute.value.params.layerName).toBe('wind')
    expect(editState()).toContain(texts.edited)

    for (const path of [
      '/node/1/map/wind/location/b',
      '/node/2/map/wind/location/a',
    ]) {
      const navigation = router.push(path)
      await flush()
      await click(en.common.cancel)
      await navigation
      expect(router.currentRoute.value.path).toBe('/node/1/map/wind/location/a')
    }
  })

  it('leaves without a question when there are no edits', async () => {
    const { router } = await mount()
    await click(texts.editReport)
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/other')
  })

  it('asks before the tab is closed, only with edits', async () => {
    await mount()
    const close = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(close()).toBe(false)
    await typeText()
    expect(close()).toBe(true)
  })

  it('says that a style sheet failed, also when only printing found out', async () => {
    await mount()
    const styleNotice = () => container.querySelectorAll('output')[1]
    expect(styleNotice().textContent).toBe('')
    vi.mocked(printDynamicReport).mockResolvedValueOnce({
      isStyleMissing: true,
    })
    await exportAs(texts.savePdf)
    expect(styleNotice().textContent).toBe(texts.styleSheetFailed)
    expect(container.textContent).not.toContain(texts.printFailed)
  })

  it('shows the notice of the report content about a failed style sheet', async () => {
    await mount()
    await click('Fail')
    expect(container.textContent).toContain(texts.styleSheetFailed)
  })

  it('passes the time of the report shown in the editor to the screenshot dialog when behind the display', async () => {
    const { props } = await mount({
      initialNodeId: 'estuary-report',
    } as Partial<ReturnType<typeof initial>>)
    await typeText()
    await moveTo(props, '03:40')

    expect(props.time).toBe('2026-12-25T03:40:00.000Z')
    expect(lastScreenshotDialogProps.current.reportTime).toBe(
      '2026-12-25T03:30:00.000Z',
    )
    expect(lastScreenshotDialogProps.current.initialNodeId).toBe(
      'estuary-report',
    )
  })
})
