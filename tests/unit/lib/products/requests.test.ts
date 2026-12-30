// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { compareVersions } from '@/lib/products'
import {
  fetchLatestArchiveProduct,
  fetchProduct,
  postFileProduct,
  postProduct,
} from '@/lib/products/requests'
import { getArchiveProducts } from '@/services/useProducts'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
vi.mock('@/lib/products/local', () => ({
  FEWS_PRODUCT_ATTRIBUTE_LOCAL: 'fews:local',
  storeLocalProductsMetaData: vi.fn(),
}))
vi.mock('@/services/useProducts', () => ({ getArchiveProducts: vi.fn() }))

let sent: string
beforeEach(() => {
  vi.stubGlobal('fetch', async (request: Request) => {
    sent = request.url
    return Response.json({ productsMetadata: [{}] })
  })
})
afterEach(() => vi.unstubAllGlobals())

const archive = 'https://fews.test/archive/'
const time = '2026-02-03T09:00:00Z'

test('sends ordinary values under the same names as before', async () => {
  await postProduct(archive, 'Basin', 'Forecasts', time, 'x', 'a.html', {
    productId: 'bulletin',
    'fews:local': 'true',
  })
  expect(sent.startsWith(`${archive}products?areaId=Basin&`)).toBe(true)
  expect(decodeURIComponent(sent)).toBe(
    `${archive}products?areaId=Basin&sourceId=Forecasts&timeZero=${time}&fileName=a.html&attribute(productId)=bulletin`,
  )
})

test.each(['Rain & snow', 'Report #3', '1+1=2', '100%', 'Why?', 'a%20b'])(
  'sends %s as it is, encoded once',
  async (text) => {
    const attributes = { name: text, productId: 'bulletin' }
    await postProduct(archive, text, 'S', time, 'x', text, attributes)
    let query = new URL(sent).searchParams
    expect(sent).not.toContain('+')
    expect(query.get('areaId')).toBe(text)
    expect(query.get('fileName')).toBe(text)
    expect(query.get('attribute(name)')).toBe(text)
    expect(query.get('attribute(productId)')).toBe('bulletin')

    const file = new File(['x'], 'a.pdf')
    await postFileProduct(archive, 'A', 'S', time, file, attributes)
    query = new URL(sent).searchParams
    expect(query.get('attribute(name)')).toBe(text)
    expect(query.get('attribute(productId)')).toBe('bulletin')
  },
)

test.each([
  ['10', '9'],
  ['1000', '2'],
  ['v10', 'v9'],
  ['b', 'a'],
  ['1', ''],
  ['1', undefined],
])('version %s is later than %s', (later, earlier) => {
  expect(compareVersions(later, earlier)).toBeGreaterThan(0)
  expect(compareVersions(earlier, later)).toBeLessThan(0)
  expect(compareVersions(later, later)).toBe(0)
})

test('takes version 10 as the latest product, not 9', async () => {
  const versions = ['9', '10', '2'].map((version) => ({ version }))
  vi.mocked(getArchiveProducts).mockResolvedValue(versions as never)
  const latest = await fetchLatestArchiveProduct('', {} as never, {})
  expect(latest?.version).toBe('10')
})

/** As `fetch` gives it, after following a redirect to `url` */
function redirected(body: string, url: string) {
  return Object.defineProperties(new Response(body), {
    redirected: { value: true },
    url: { value: url },
  })
}

const template = { relativePathProducts: ['templates/a.html'] } as never
const content = '/rest/fewspiservice/v1/archive/products/id?relativePath=a'

test('does not take a login page for the product', async () => {
  vi.stubGlobal('fetch', async () =>
    redirected('<form></form>', 'https://login.test/signin?next=products'),
  )
  await expect(fetchProduct('https://fews.test', template)).rejects.toThrow()
})

test.each([
  [
    'was redirected to the same request elsewhere',
    redirected('<p>Hi</p>', `https://other.test/fews${content}`),
    '<p>Hi</p>',
  ],
  ['is empty', new Response(''), ''],
])('takes a product that %s', async (_, response, text) => {
  vi.stubGlobal('fetch', async () => response)
  await expect(fetchProduct('https://fews.test', template)).resolves.toBe(text)
})
