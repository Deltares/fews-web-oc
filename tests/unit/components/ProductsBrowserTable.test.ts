// @vitest-environment jsdom
import {
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { createPinia } from 'pinia'
import { createApp, h, nextTick } from 'vue'
import ProductsBrowserTable from '@/components/products/ProductsBrowserTable.vue'
import { i18n, loadLocale, setI18nLanguage } from '@/plugins/i18n'
import { postProduct } from '@/lib/products/requests'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import { useAlertsStore } from '@/stores/alerts'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'http://fews.test' },
}))
vi.mock('@/services/useCurrentUser', () => ({
  useCurrentUser: () => ({ preferredUsername: { value: 'Alex' } }),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
vi.mock('@/lib/products/requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/products/requests')>()),
  postProduct: vi.fn(),
  deleteProduct: vi.fn(),
}))

const product = (name: string, timeZero: string): ProductMetaDataType => ({
  key: name,
  version: '1',
  areaId: 'Basin',
  sourceId: 'Forecasts',
  relativePathMetaDataFile: `${name}.xml`,
  relativePathProducts: [`${name}.html`],
  dataSetCreationTime: timeZero,
  timeZero,
  attributes: { name, productId: name },
})

// Sorted on their text these months would come as April, February, January
const products = [
  product('February', '2026-02-03T09:00:00Z'),
  product('April', '2026-04-03T09:00:00Z'),
  product('Create new', '2026-01-03T09:00:00Z'),
]

let unmount: () => void

beforeAll(() => loadLocale('en-GB'))
beforeEach(() => {
  setDisplayTimeZone('UTC')
  vi.stubGlobal('fetch', async () => new Response('<html></html>'))
})
afterEach(() => {
  unmount()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
})

function mountTable() {
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    render: () =>
      h(ProductsBrowserTable, {
        products,
        config: {
          type: 'table',
          preview: false,
          headers: [{ property: 'timeZero', title: 'T0' }],
        },
      }),
  })
  app.use(i18n)
  app.use(createPinia())
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  return root
}

const column = (root: Element) =>
  [...root.querySelectorAll('tbody tr td:first-child')].map((cell) =>
    cell.textContent!.trim(),
  )

test('sorts on the time, not on its text', async () => {
  const root = mountTable()
  root.querySelector<HTMLButtonElement>('thead button')!.click()
  await nextTick()

  expect(column(root)).toEqual([
    '3 Jan 2026, 09:00:00',
    '3 Feb 2026, 09:00:00',
    '3 Apr 2026, 09:00:00',
  ])
})

test('sends the time of a new product as the server gave it', async () => {
  const root = mountTable()
  root
    .querySelector<HTMLButtonElement>('[aria-label="Create new product"]')!
    .click()

  await vi.waitFor(() => expect(postProduct).toHaveBeenCalled())
  expect(vi.mocked(postProduct).mock.calls[0][3]).toBe('2026-01-03T09:00:00Z')
})

test.each([
  ['the server answers with an error page', async () => errorPage()],
  ['the server is not reached', async () => Promise.reject(new TypeError())],
])('saves no new product when %s for the template', async (_, answer) => {
  await setI18nLanguage(i18n, 'en')
  vi.stubGlobal('fetch', answer)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const root = mountTable()
  root
    .querySelector<HTMLButtonElement>('[aria-label="Create new product"]')!
    .click()

  await vi.waitFor(() =>
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: 'The new product could not be created.' },
    ]),
  )
  expect(postProduct).not.toHaveBeenCalled()
})

function errorPage() {
  return new Response('<html><h1>HTTP Status 500</h1></html>', { status: 500 })
}
