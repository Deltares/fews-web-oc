// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { postFileProduct } from '@/lib/products/requests'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
vi.mock('@/lib/products/local', () => ({
  storeLocalProductsMetaData: vi.fn(),
}))

afterEach(() => vi.unstubAllGlobals())

test.each([
  ['Report.pdf', 'Report.pdf'],
  ['Report #3.PDF', 'Report #3.pdf'],
  ['Why?.html', 'Why?.html'],
  ['100%.v2.html', '100%.v2.html'],
  ['Report', 'Report'],
])('uploads %s as %s', async (name, sentName) => {
  let sent: FormData | undefined
  // The body of a Request cannot be read back in jsdom
  vi.stubGlobal(
    'Request',
    class {
      constructor(_url: string, init: { body: FormData }) {
        sent = init.body
      }
    },
  )
  vi.stubGlobal('fetch', async () => Response.json({ productsMetadata: [{}] }))

  await postFileProduct(
    'https://fews.test/archive/',
    'Basin',
    'Forecasts',
    '2026-02-03T09:00:00Z',
    new File(['x'], name),
    {},
  )

  expect((sent!.get('file') as File).name).toBe(sentName)
})
