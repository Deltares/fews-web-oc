import { expect, test } from 'vite-plus/test'
import { getProductURL } from '@/components/products/productTools'
import type { ProductMetaDataType } from '@/services/useProducts/types'

const url = (relativePath: string) =>
  getProductURL('https://fews.test', {
    relativePathProducts: [relativePath],
  } as ProductMetaDataType)

test.each([
  'Basin/level #2/bulletin.html',
  'Basin/R&D/bulletin.html',
  'Basin/why?/bulletin.html',
  'Basin/100%/bulletin.html',
  'Basin/two words/a+b.html',
  'Basin/%20/bulletin.html',
])('asks for the product of %s', (relativePath) => {
  const asked = new URL(url(relativePath))

  // As the server reads it
  expect(asked.searchParams.get('relativePath')).toBe(relativePath)
  expect([...asked.searchParams.keys()]).toEqual(['relativePath'])
  expect(asked.hash).toBe('')
})

test('has no address without a file', () => {
  expect(url('')).toBe('')
})
