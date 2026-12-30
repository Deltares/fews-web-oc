// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h } from 'vue'
import UploadProductForm from '@/components/products/UploadProductForm.vue'
import {
  fetchLatestArchiveProduct,
  fetchProduct,
  postProduct,
} from '@/lib/products/requests'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { useAlertsStore } from '@/stores/alerts'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://fews.test/' },
}))
vi.mock('@/lib/products/requests', () => ({
  fetchLatestArchiveProduct: vi.fn(),
  fetchProduct: vi.fn(),
  postProduct: vi.fn(),
  postFileProduct: vi.fn(),
}))

const saved = vi.fn()
const closed = vi.fn()
let unmount = () => {}

beforeEach(async () => {
  await setI18nLanguage(i18n, 'en')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  unmount()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

function createNew() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const root = document.body.appendChild(document.createElement('table'))
  const archiveProduct = {
    id: 'bulletin',
    name: 'Bulletin',
    areaId: 'Basin',
    sourceId: 'Forecasts',
  }
  const app = createApp(() =>
    h(UploadProductForm, {
      type: 'new',
      author: 'Alex',
      compose: [{ archiveProduct, template: { id: 'template_bulletin' } }],
      viewPeriod: {},
      onSaved: saved,
      onClose: closed,
    } as never),
  )
  app.use(i18n)
  app.use(pinia)
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
}

const template = { relativePathProducts: ['templates/bulletin.html'] } as never

test('saves the template as the new product', async () => {
  vi.mocked(fetchLatestArchiveProduct).mockResolvedValue(template)
  vi.mocked(fetchProduct).mockResolvedValue('<p>Template</p>')
  createNew()

  await vi.waitFor(() => expect(closed).toHaveBeenCalled())
  expect(vi.mocked(postProduct).mock.calls[0][4]).toBe('<p>Template</p>')
  expect(saved).toHaveBeenCalled()
  expect(useAlertsStore().alerts).toEqual([])
})

test.each([
  [
    'does not load',
    () => {
      vi.mocked(fetchLatestArchiveProduct).mockResolvedValue(template)
      vi.mocked(fetchProduct).mockRejectedValue(new Error('<html></html>'))
    },
  ],
  [
    'is not there',
    () => vi.mocked(fetchLatestArchiveProduct).mockResolvedValue(undefined),
  ],
])('says so and stays open when the template %s', async (_, arrange) => {
  arrange()
  createNew()

  await vi.waitFor(() =>
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: 'The new product could not be created.' },
    ]),
  )
  expect(postProduct).not.toHaveBeenCalled()
  expect(saved).not.toHaveBeenCalled()
  expect(closed).not.toHaveBeenCalled()
})
