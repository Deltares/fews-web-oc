// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref, shallowRef } from 'vue'
import Product from '@/components/products/Product.vue'
import ProductView from '@/components/products/ProductView.vue'
import { clickDownloadUrl } from '@/lib/download'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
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
  key = 'bulletin',
): ProductMetaDataType => ({
  key,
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

beforeEach(async () => {
  await setI18nLanguage(i18n, 'en')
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

/** Requests that the test answers itself, by a part of the URL */
function stubAnswers() {
  const answers = new Map<string, (response: Response) => void>()
  const fetchStub = vi.fn(
    (request: Request) =>
      new Promise<Response>((resolve) => answers.set(request.url, resolve)),
  )
  vi.stubGlobal('fetch', fetchStub)
  const answer = async (file: string, response: Response) => {
    const isAsked = (url: string) => url.endsWith(file)
    await vi.waitFor(() => expect([...answers.keys()].some(isAsked)).toBe(true))
    const url = [...answers.keys()].find(isAsked)!
    answers.get(url)!(response)
    answers.delete(url)
    // The answer passes through a few promises
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return { answer, fetchStub }
}

const reportA = product(['a.html'], {}, 'a')
const reportB = {
  ...product(['b.html'], {}, 'b'),
  timeZero: '2026-02-04T09:00:00Z',
}

/** The view, with product A selected */
function mountReports() {
  const productKey = ref('a')
  const root = mount(() =>
    h(ProductView, { productKey: productKey.value, editPermissions: true }),
  )
  products.value = [reportA, reportB]
  return { root, productKey }
}

const lastBlob = () =>
  vi.mocked(URL.createObjectURL).mock.lastCall![0] as unknown as Blob

test('ignores a late answer of a product that is no longer selected', async () => {
  const { answer } = stubAnswers()
  const { root, productKey } = mountReports()
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  productKey.value = 'b'

  await answer('b.html', new Response('<p>Report B</p>'))
  await answer('a.html', new Response('<p>Report A</p>'))

  expect(shownAs(root)).toBe('html')
  expect(await lastBlob().text()).toBe('<p>Report B</p>')
})

test('has no edit button or menu while the next product loads', async () => {
  const { answer } = stubAnswers()
  const { root, productKey } = mountReports()
  await answer('a.html', new Response('<p>Report A</p>'))
  expect(editButton(root)).toBeDefined()

  productKey.value = 'b'
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(editButton(root)).toBeUndefined()
  expect(root.querySelector('[aria-label="Product actions"]')).toBeNull()

  await answer('b.html', new Response('<p>Report B</p>'))
  expect(editButton(root)).toBeDefined()
})

test('shows an error instead of an answer that is not a product', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { answer } = stubAnswers()
  const { root } = mountReports()
  await answer('a.html', new Response('<p>Log in</p>', { status: 401 }))

  expect(root.textContent).toContain('This report could not be loaded.')
  expect(root.querySelector('iframe')).toBeNull()
  expect(editButton(root)).toBeUndefined()

  const retry = [...root.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === 'Try again',
  )!
  retry.click()
  await answer('a.html', new Response('<p>Report A</p>'))
  expect(shownAs(root)).toBe('html')
  expect(root.textContent).not.toContain('could not be loaded')
})

test('keeps the last product and shows errors in an analysis', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { answer } = stubAnswers()
  const shown = shallowRef(reportA)
  const root = mount(() => h(Product, { product: shown.value }))
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  shown.value = reportB

  await answer('b.html', new Response('Not found', { status: 404 }))
  await answer('a.html', new Response('<p>Report A</p>'))

  expect(root.textContent).toContain('This report could not be loaded.')
  expect(root.querySelector('iframe')).toBeNull()
})

test('does not ask for a product without a file', async () => {
  const { fetchStub } = stubAnswers()
  const root = mount(() => h(Product, { product: product([]) }))
  await new Promise((resolve) => setTimeout(resolve, 20))

  expect(fetchStub).not.toHaveBeenCalled()
  expect(root.querySelector('iframe')).toBeNull()
})
