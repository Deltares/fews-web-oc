// @vitest-environment jsdom
import {
  PiArchiveWebserviceProvider,
  type ArchiveProductsMetadataEntry,
} from '@deltares/fews-pi-requests'
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { effectScope } from 'vue'
import { storeLocalProductsMetaData } from '@/lib/products/local'
import type { PostResponse } from '@/lib/products/types'
import { systemTimeAuthority } from '@/services/system-time'
import { useProducts } from '@/services/useProducts'

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
})

const entry = (version: string, path: string) =>
  ({
    version,
    areaId: 'Basin',
    sourceId: 'Forecasts',
    relativePathMetaDataFile: path,
    relativePathProducts: ['a.html'],
    timeZero: '2026-02-04T09:00:00Z',
    attributes: [{ key: 'productId', value: 'bulletin' }],
  }) as ArchiveProductsMetadataEntry

test('has a saved product once, before and after the server lists it', async () => {
  systemTimeAuthority.setFallbackRunningNow(new Date('2026-02-05T09:00:00Z'))
  let list = [entry('1', 'old.xml')]
  vi.spyOn(
    PiArchiveWebserviceProvider.prototype,
    'getProductsMetaData',
  ).mockImplementation(async () => ({ productsMetadata: list }) as never)
  const period = { start: { days: -7 }, end: { days: 0 } }
  const scope = effectScope()
  const { products, refresh, addSaved } = scope.run(() =>
    useProducts('https://example.test', period, [{ id: 'bulletin' }] as never),
  )!
  const versions = () => products.value.map((product) => product.version)
  await vi.waitFor(() => expect(versions()).toEqual(['1']))

  const saved = entry('', 'saved.xml') as unknown as PostResponse
  storeLocalProductsMetaData(saved, { content: '<p>Saved</p>' })
  addSaved('saved.xml')
  addSaved('saved.xml')
  expect(versions()).toEqual(['1', '1000'])

  // The server does not have it yet
  await refresh()
  expect(versions()).toEqual(['1', '1000'])
  expect(products.value[1].relativePathProducts[1]).toBe('<p>Saved</p>')

  list = [...list, entry('2', 'saved.xml')]
  await refresh()
  expect(versions()).toEqual(['1', '2'])
  scope.stop()
})
