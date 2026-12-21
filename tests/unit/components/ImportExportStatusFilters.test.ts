// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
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

test('All is checked at first and each option shows its count', () => {
  mount()
  expect(feeds()).toEqual(['import-ok', 'import-failed', 'export-ok'])
  expect(radio('Source', 'All').getAttribute('aria-checked')).toBe('true')
  expect(radio('Status', 'All').getAttribute('aria-checked')).toBe('true')
  expect(labels('Source')).toEqual(['All 3', 'Import 2', 'Export 1'])
  expect(labels('Status')).toEqual(['All 3', 'Successful 2', 'Unsuccessful 1'])
})

test('combines both filters, counts within the other filter, and says when nothing matches', async () => {
  mount()
  radio('Source', 'Import').click()
  await nextTick()
  expect(feeds()).toEqual(['import-ok', 'import-failed'])
  expect(labels('Status')).toEqual(['All 2', 'Successful 1', 'Unsuccessful 1'])

  radio('Status', 'Unsuccessful').click()
  await nextTick()
  expect(feeds()).toEqual(['import-failed'])
  expect(labels('Source')).toEqual(['All 1', 'Import 1', 'Export 0'])

  radio('Source', 'Export').click()
  await nextTick()
  expect(feeds()).toEqual([])
  expect(emptyMessage()).toBe('No unsuccessful exports')

  radio('Source', 'All').click()
  radio('Status', 'All').click()
  await nextTick()
  expect(feeds()).toEqual(['import-ok', 'import-failed', 'export-ok'])
})

test('a single-source view has no source filter', () => {
  mount('export')
  expect(document.querySelector('[aria-label="Source"]')).toBeNull()
  expect(feeds()).toEqual(['export-ok'])
  expect(labels('Status')).toEqual(['All 1', 'Successful 1', 'Unsuccessful 0'])
})
