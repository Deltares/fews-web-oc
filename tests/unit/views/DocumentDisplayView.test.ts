// @vitest-environment jsdom
import { expect, test, vi } from 'vite-plus/test'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { i18n } from '@/plugins/i18n'
import DocumentDisplayView from '@/views/DocumentDisplayView.vue'

const documentDisplay = shallowRef({ id: 'a', type: 'report', days: 1 })
const setups = vi.hoisted(() => vi.fn())

vi.mock('@/services/useDocumentDisplay', () => ({
  useDocumentDisplay: () => ({ documentDisplay, isLoading: false }),
}))
vi.mock('@/components/products/ProductsBrowserView.vue', () => ({
  default: {},
}))
vi.mock('@/components/products/ProductsComposeView.vue', () => ({
  default: {},
}))
vi.mock('@/views/ProductReportView.vue', () => ({
  default: { props: ['config'], setup: setups, render: () => null },
}))

test('starts a new report page for another display only', async () => {
  const app = createApp(() => h(DocumentDisplayView))
  app.use(i18n).mount(document.createElement('div'))
  documentDisplay.value = { id: 'a', type: 'report', days: 2 }
  await nextTick()
  expect(setups).toHaveBeenCalledTimes(1)

  documentDisplay.value = { id: 'b', type: 'report', days: 2 }
  await nextTick()
  expect(setups).toHaveBeenCalledTimes(2)
  app.unmount()
})
