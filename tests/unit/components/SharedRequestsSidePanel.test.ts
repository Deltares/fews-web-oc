// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import SharedRequestsSidePanel from '@/components/sidepanel/SharedRequestsSidePanel.vue'
import de from '@/locales/de.json'
import en from '@/locales/en.json'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

vi.mock('@/services/useSharedRequestHistory', async () => {
  const { shallowRef } = await import('vue')
  const entry = {
    id: 1,
    key: 'https://example.test/rest/fewspiservice/v1/locations',
    startedAt: Date.UTC(2026, 0, 1),
    subscriberCount: 1,
    peakSubscriberCount: 1,
    state: 'in-flight',
  }
  return {
    sharedRequestHistory: shallowRef([entry]),
    clearEndedSharedRequestHistory: () => {},
  }
})

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResizeObserver: (_: unknown, callback: (entries: object[]) => void) => {
    void nextTick(() => callback([{ contentRect: { width: 300 } }]))
  },
}))

afterEach(() => {
  document.body.replaceChildren()
})

it('has the hover texts of the chart in a language that is loaded later', async () => {
  await setI18nLanguage(i18n, 'en-GB')
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp(SharedRequestsSidePanel).use(i18n)
  app.mount(root)
  const hoverText = () => root.querySelector('circle title')?.textContent
  await vi.waitFor(() => expect(hoverText()).toContain(en.sharedRequests.unit))

  await setI18nLanguage(i18n, 'de')
  await nextTick()
  expect(hoverText()).toContain(de.sharedRequests.unit)
  app.unmount()
})
