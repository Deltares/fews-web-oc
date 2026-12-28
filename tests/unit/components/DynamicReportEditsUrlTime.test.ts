// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { type App, createApp, defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import DynamicReportWorkspace from '@/components/reports/DynamicReportWorkspace.vue'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { countDateChangeByHand } from '@/services/useSelectedDate/dateChangesByHand'
import { useDisplayTime, type DisplayTime } from '@/services/useDisplayTime'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import en from '@/locales/en.json'

vi.mock('@/components/reports/dynamic/NodeScreenshotDialog.vue', () => ({
  default: defineComponent({ setup: () => () => null }),
}))
vi.mock('@/components/reports/tiptap/BaseMenu.vue', () => ({
  default: defineComponent({ setup: () => () => null }),
}))
// Types in the editor
vi.mock('@/components/reports/DynamicReportContent.vue', () => ({
  default: defineComponent({
    props: ['html', 'editable', 'initialEditorHtml'],
    emits: ['update', 'styles-loaded'],
    setup(props, { emit }) {
      return () =>
        h('div', { class: 'report', 'data-html': props.html }, [
          props.editable
            ? h(
                'button',
                { onClick: () => emit('update', '<p>typed</p>') },
                'Type',
              )
            : null,
        ])
    },
  }),
}))

const first = '2026-12-25T03:00:00.000Z'
const second = '2026-12-25T05:00:00.000Z'
const texts = en.dynamicReport

/** Longer than the rest of the slider before the URL gets its time */
async function rest() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 600))
  await nextTick()
}

/**
 * The full display of a dynamic report as far as its time goes: the time of
 * the display is the time in the URL, and the report is the one for that time.
 */
describe('a dynamic report with edits when the time in the URL changes', () => {
  let app: App
  let container: HTMLElement
  let display: DisplayTime

  beforeEach(async () => {
    vi.stubEnv('TZ', 'UTC')
    await setI18nLanguage(i18n, 'en-GB')
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    app.unmount()
    container.remove()
  })

  async function mount() {
    const Page = defineComponent({
      setup() {
        display = useDisplayTime(true)
        return () => {
          const time = display.selectedDate.value?.toISOString()
          return h(DynamicReportWorkspace, {
            html: `<p>report ${time}</p>`,
            displayId: 'forecast',
            time,
            canEdit: true,
            settings: getDefaultSettings(),
          })
        }
      },
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/node/:id', component: Page }],
    })
    await router.push(`/node/1?time=${first}`)
    app = createApp({ render: () => h(RouterView) })
    app.use(router)
    app.use(i18n)
    app.mount(container)
    await rest()
    return router
  }

  const button = (label: string) =>
    Array.from(document.querySelectorAll('button')).find(
      (element) => element.textContent?.trim() === label,
    )
  const shownHtml = () =>
    container.querySelector<HTMLElement>('.report')?.dataset.html
  const editState = () =>
    container.querySelector('[data-testid="report-edit-state"]')?.textContent

  it('keeps the edits, asks nothing and says that the report is behind', async () => {
    const router = await mount()
    // Another entry of the same display, as after a click on a location
    await router.push(`/node/1?time=${first}&location=a`)
    // The user chooses another time; the URL of this entry follows
    countDateChangeByHand()
    display.requestedDate.value = undefined
    display.selectedDate.value = new Date(second)
    await rest()
    expect(router.currentRoute.value.query.time).toBe(second)
    expect(shownHtml()).toContain(`report ${second}`)

    // Edits in the report for that time
    button(texts.editReport)!.click()
    await nextTick()
    button('Type')!.click()
    await nextTick()
    expect(editState()).toBeDefined()
    const edited = editState()

    // Browser back: the time of the URL changes from outside
    router.back()
    await rest()
    expect(router.currentRoute.value.fullPath).toBe(`/node/1?time=${first}`)
    expect(display.selectedDate.value).toEqual(new Date(first))

    // The report with edits is still there, for its own time
    expect(button('Type')).toBeDefined()
    expect(editState()).toBe(edited)
    expect(shownHtml()).not.toContain(`report ${first}`)
    // The bar says that the display is at another time, and offers the choice
    expect(button(texts.keepEdits)).toBeDefined()
    expect(button(texts.discardAndUpdate)).toBeDefined()
    // Nothing was asked: no question about leaving or discarding
    expect(document.body.textContent).not.toContain(
      en.common.unsavedChangesExitWarning,
    )
    expect(document.body.textContent).not.toContain(texts.discardWarning)
    // And the URL stays at the time of that entry
    expect(router.currentRoute.value.query.time).toBe(first)

    // The edits are only given up when the user says so
    button(texts.discardAndUpdate)!.click()
    await rest()
    expect(editState()).toBeUndefined()
    expect(shownHtml()).toContain(`report ${first}`)
  })
})
