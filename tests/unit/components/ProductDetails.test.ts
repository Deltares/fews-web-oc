// @vitest-environment jsdom
import { expect, test } from 'vite-plus/test'
import { createApp, h } from 'vue'
import ProductDetails from '@/components/products/ProductDetails.vue'
import type { ProductMetaDataType } from '@/services/useProducts/types'

test('shows a time that is not a date as it is', () => {
  const product = {
    key: 'Summary',
    timeZero: 'unknown run',
    attributes: {},
  } as ProductMetaDataType
  const root = document.createElement('div')
  const app = createApp({ render: () => h(ProductDetails, { product }) })
  app.component('RouterLink', {
    setup:
      (_, { slots }) =>
      () =>
        h('a', slots.default?.()),
  })
  app.mount(root)

  expect(root.querySelector('small')!.textContent!.trim()).toBe('unknown run')
  app.unmount()
})
