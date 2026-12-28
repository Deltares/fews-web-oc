// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref, shallowRef } from 'vue'
import Product from '@/components/products/Product.vue'
import ProductView from '@/components/products/ProductView.vue'
import { clickDownloadUrl } from '@/lib/download'
import { i18n } from '@/plugins/i18n'
import type { ProductMetaDataType } from '@/services/useProducts/types'

const products = shallowRef<ProductMetaDataType[]>([])

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'documents', params: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://fews.test/FewsWebServices' },
}))
vi.mock('@/services/useCurrentUser', () => ({
  useCurrentUser: () => ({ userName: ref('Alex') }),
}))
vi.mock('@/services/useLogDisplay', () => ({
  useLogDisplay: () => ({ logDisplay: ref() }),
}))
vi.mock('@/services/useProducts', () => ({
  useProducts: () => ({
    products,
    refresh: vi.fn(),
    lastUpdated: ref(null),
    isLoading: ref(false),
  }),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
vi.mock('@/lib/download', () => ({ clickDownloadUrl: vi.fn() }))

const product = (
  relativePathProducts: string[],
  attributes: Record<string, string> = {},
): ProductMetaDataType => ({
  key: 'bulletin',
  version: '1',
  areaId: 'Basin',
  sourceId: 'Forecasts',
  relativePathMetaDataFile: 'metaData.xml',
  relativePathProducts,
  dataSetCreationTime: '2026-02-03T09:00:00Z',
  timeZero: '2026-02-03T09:00:00Z',
  attributes: { name: 'Bulletin', ...attributes },
})

let unmount = () => {}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response('<p>Dear reader</p>'))
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:product')
})
afterEach(() => {
  unmount()
  products.value = []
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mount(render: () => ReturnType<typeof h>) {
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({ render })
  app.use(i18n)
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  return root
}

async function open(item: ProductMetaDataType) {
  const root = mount(() =>
    h(ProductView, { productKey: item.key, editPermissions: true }),
  )
  products.value = [item]
  await vi.waitFor(() =>
    expect(root.querySelector('[src^="blob:product"]')).not.toBeNull(),
  )
  return root
}

/** How the product is shown */
function shownAs(root: Element) {
  if (root.querySelector('img')) return 'img'
  const frame = root.querySelector('iframe')!
  if (frame.title === 'Product Viewer') return 'html'
  return frame.getAttribute('src')!.includes('#view=FitH') ? 'pdf' : 'iframe'
}

const editButton = (root: Element) =>
  [...root.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === 'edit',
  )

function downloadName(root: Element) {
  root.querySelector<HTMLElement>('[aria-label="Download"]')!.click()
  return vi.mocked(clickDownloadUrl).mock.calls[0][1]
}

const folder = 'v1.2/2026-02-03'

test.each([
  ['html', [`${folder}/report.html`], 'html', 'Bulletin.html'],
  ['upper case', [`${folder}/REPORT.HTML`], 'html', 'Bulletin.html'],
  ['pdf', [`${folder}/report.pdf`], 'pdf', 'Bulletin.pdf'],
  ['image', [`${folder}/chart.png`], 'img', 'Bulletin.png'],
  ['text', [`${folder}/notes.txt`], 'iframe', 'Bulletin.txt'],
  ['unknown', [`${folder}/data.xyz`], 'iframe', 'Bulletin.xyz'],
  ['no extension', [`${folder}/report`], 'iframe', 'Bulletin'],
  [
    'more than one file',
    [`${folder}/report.html`, `${folder}/chart.png`],
    'html',
    'Bulletin.html',
  ],
])(
  'shows and downloads a product from the server: %s',
  async (_, files, view, name) => {
    const root = await open(product(files))

    expect(shownAs(root)).toBe(view)
    // Only HTML can be edited and sent
    const isHtml = view === 'html'
    expect(editButton(root) !== undefined).toBe(isHtml)
    expect(root.querySelector('[aria-label="Product actions"]') !== null).toBe(
      isHtml,
    )
    expect(downloadName(root)).toBe(name)
  },
)

test.each([
  ['saved report', ['report.html', '<p>Mine</p>', ''], 'html', 'Bulletin.html'],
  ['uploaded image', ['chart.PNG', '', 'blob:product'], 'img', 'Bulletin.png'],
])('shows and downloads a local product: %s', async (_, files, view, name) => {
  const root = await open(product(files, { 'fews:local': 'true' }))

  expect(shownAs(root)).toBe(view)
  expect(downloadName(root)).toBe(name)
})

test('shows an image of an analysis as an image', async () => {
  const root = mount(() =>
    h(Product, { product: product([`${folder}/chart.png`]) }),
  )
  await vi.waitFor(() => expect(root.querySelector('img')).not.toBeNull())
  expect(root.querySelector('iframe')).toBeNull()
})
