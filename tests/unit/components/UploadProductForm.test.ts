// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h, nextTick } from 'vue'
import UploadProductForm from '@/components/products/UploadProductForm.vue'
import {
  fetchLatestArchiveProduct,
  fetchProduct,
  postFileProduct,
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

function mount(props: Record<string, unknown>) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const root = document.body.appendChild(document.createElement('table'))
  const app = createApp(() =>
    h(UploadProductForm, {
      author: 'Alex',
      viewPeriod: {},
      onSaved: saved,
      onClose: closed,
      ...props,
    } as never),
  )
  app.use(i18n)
  app.use(pinia)
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  return root
}

const submit = (root: Element) =>
  root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()

function createNew() {
  const archiveProduct = {
    id: 'bulletin',
    name: 'Bulletin',
    areaId: 'Basin',
    sourceId: 'Forecasts',
  }
  submit(
    mount({
      type: 'new',
      compose: [{ archiveProduct, template: { id: 'template_bulletin' } }],
    }),
  )
}

async function upload(props: Record<string, unknown> = {}) {
  const root = mount({
    type: 'upload',
    name: 'Bulletin',
    areaId: 'Basin',
    sourceId: 'Forecasts',
    ...props,
  })
  const input = root.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', {
    value: [new File(['x'], 'a.pdf', { type: 'application/pdf' })],
  })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  submit(root)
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

test('closes after an upload', async () => {
  await upload()

  await vi.waitFor(() => expect(closed).toHaveBeenCalled())
  expect(postFileProduct).toHaveBeenCalled()
  expect(useAlertsStore().alerts).toEqual([])
})

test.each([
  [
    'the server refuses it',
    () => {
      vi.mocked(postFileProduct).mockRejectedValue(new Error('No'))
      return upload()
    },
  ],
  ['there is no source for it', () => upload({ sourceId: '' })],
])('says so and stays open when %s', async (_, send) => {
  await send()

  await vi.waitFor(() =>
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: 'The product could not be uploaded.' },
    ]),
  )
  expect(saved).not.toHaveBeenCalled()
  expect(closed).not.toHaveBeenCalled()
})
