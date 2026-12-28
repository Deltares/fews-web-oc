import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { hashObject, keyForProductMetaDataType } from '@/services/useProducts'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: vi.fn(),
}))

describe('hash of a product', () => {
  afterEach(() => vi.unstubAllGlobals())

  // The id of an uploaded product is made from it, so that a next version of
  // the product has the same id. The hashes are of `shasum -a 256`.
  it('stays the same, in any order of the keys', () => {
    const hash =
      '89c29e297c79d3d784461126cb90d0b8a71901099c610babbd88f1e97f15c2ff'

    expect(hashObject({ name: 'Überblick 水位', author: 'Zoë' })).toBe(hash)
    expect(hashObject({ author: 'Zoë', name: 'Überblick 水位' })).toBe(hash)
  })

  it('does not need the cryptography of a page with https', () => {
    vi.stubGlobal('crypto', {})
    const entry = {
      id: '1',
      areaId: 'area',
      attributes: [{ value: 'Report', key: 'name' }],
      relativePathMetaDataFile: 'a.xml',
      relativePathProducts: ['a.html'],
    } as unknown as Parameters<typeof keyForProductMetaDataType>[0]

    expect(keyForProductMetaDataType(entry)).toBe(
      'f08abcdd10a526d112fdeff6b7360c793c6927b29b7bb4f97e4b2d5f1733d766',
    )
  })
})
