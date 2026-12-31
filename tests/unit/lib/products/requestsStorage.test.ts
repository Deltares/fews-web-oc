// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { postFileProduct, postProduct } from '@/lib/products/requests'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

const saved = {
  version: '1',
  timeZero: '2026-02-03T09:00:00Z',
  relativePathMetaDataFile: 'bulletin/metaData.xml',
  relativePathProducts: ['bulletin/a.html'],
  attributes: [{ key: 'productId', value: 'bulletin' }],
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ productsMetadata: [saved] }),
  )
  vi.stubGlobal('sessionStorage', {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('Full', 'QuotaExceededError')
    },
  })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:product')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const archive = 'https://fews.test/archive/'
const time = saved.timeZero

test.each([
  ['text', () => postProduct(archive, 'A', 'S', time, 'x', 'a.html', {})],
  [
    'file',
    () =>
      postFileProduct(archive, 'A', 'S', time, new File(['x'], 'a.pdf'), {}),
  ],
])(
  'a %s is saved, also when this browser cannot keep a copy',
  async (_, post) => {
    await expect(post()).resolves.toEqual(saved)
  },
)
