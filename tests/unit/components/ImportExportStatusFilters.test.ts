// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import ImportExportStatusControl from '@/components/systemmonitor/ImportExportStatusControl.vue'
import type { ImportExportStatusItem } from '@/components/systemmonitor/statusTypes'

function statusItem(
  dataFeed: string,
  statusType: 'import' | 'export',
  filesFailedCount: number,
): ImportExportStatusItem {
  return {
    mcId: 'mc',
    directory: '',
    dataFeed,
    lastSuccessfulFile: '',
    filesSuccessfulCount: 1,
    filesFailedCount,
    statusType,
  }
}

vi.mock('@/components/systemmonitor/useImportExportStatus', () => ({
  useImportExportStatus: () => ({
    statusItems: ref([
      statusItem('import-ok', 'import', 0),
      statusItem('import-failed', 'import', 2),
      statusItem('export-ok', 'export', 0),
    ]),
    loaded: ref(true),
    startPolling: vi.fn(),
    stopPolling: vi.fn(),
  }),
}))
vi.mock('@/components/ui/virtual/UiVirtualList.vue', () => ({
  default: defineComponent({
    props: { items: { type: Array, required: true } },
    setup:
      (props, { slots }) =>
      () =>
        h(
          'ul',
          props.items.map((item) => h('li', slots.default?.({ item }))),
        ),
  }),
}))
vi.mock('@/components/systemmonitor/ImportExportStatusSummary.vue', () => ({
  default: defineComponent({
    props: { item: { type: Object, required: true } },
    setup: (props) => () => h('span', { 'data-feed': '' }, props.item.dataFeed),
  }),
}))

let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

function mount(statusType: 'import' | 'export' | 'all' = 'all') {
  app = createApp({
    render: () => h(ImportExportStatusControl, { statusType }),
  })
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(document.body.appendChild(document.createElement('div')))
}

function feeds() {
  return [...document.querySelectorAll('[data-feed]')].map(
    (el) => el.textContent,
  )
}

function radio(group: string, name: string) {
  return [
    ...document.querySelectorAll(
      `[role="radiogroup"][aria-label="${group}"] [role="radio"]`,
    ),
  ].find((el) => el.textContent?.trim().startsWith(name)) as HTMLElement
}

function labels(group: string) {
  return [
    ...document.querySelectorAll(
      `[role="radiogroup"][aria-label="${group}"] [role="radio"]`,
    ),
  ].map((el) => el.textContent?.replace(/\s+/g, ' ').trim())
}

function emptyMessage() {
  return document.querySelector('p')?.textContent?.trim()
}

function failedOnly() {
  return [...document.querySelectorAll<HTMLElement>('[aria-pressed]')].find(
    (el) => el.textContent?.includes('Failed only'),
  )!
}

function text(element: HTMLElement) {
  return element.textContent?.replace(/\s+/g, ' ').trim()
}

test('everything is shown at first and each filter shows its count', () => {
  mount()
  expect(feeds()).toEqual(['import-ok', 'import-failed', 'export-ok'])
  expect(radio('Source', 'All').getAttribute('aria-checked')).toBe('true')
  expect(labels('Source')).toEqual(['All 3', 'Import 2', 'Export 1'])
  expect(failedOnly().getAttribute('aria-pressed')).toBe('false')
  expect(text(failedOnly())).toBe('Failed only 1')
})

test('combines both filters, counts within the other filter, and says when nothing matches', async () => {
  mount()
  failedOnly().click()
  await nextTick()
  expect(feeds()).toEqual(['import-failed'])
  expect(failedOnly().getAttribute('aria-pressed')).toBe('true')
  expect(labels('Source')).toEqual(['All 1', 'Import 1', 'Export 0'])

  radio('Source', 'Export').click()
  await nextTick()
  expect(feeds()).toEqual([])
  expect(text(failedOnly())).toBe('Failed only 0')
  expect(emptyMessage()).toBe('No failed exports')

  failedOnly().click()
  radio('Source', 'All').click()
  await nextTick()
  expect(feeds()).toEqual(['import-ok', 'import-failed', 'export-ok'])
})

test('a single-source view has no source filter', async () => {
  mount('export')
  expect(document.querySelector('[role="radiogroup"]')).toBeNull()
  expect(feeds()).toEqual(['export-ok'])
  expect(text(failedOnly())).toBe('Failed only 0')
})
