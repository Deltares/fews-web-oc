// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { createApp, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import en from '@/locales/en.json'
import SidePanelContent from '@/components/sidepanel/SidePanelContent.vue'

vi.mock('@/services/useBreakpoints', () => ({
  useBreakpoints: () => ({ mdAndDown: ref(false) }),
}))
const agent = createAgent()
test('names the desktop panel and exposes back, pin and close actions', async () => {
  document.body.innerHTML =
    '<div id="main-side-panel"></div><div id="app"></div>'
  const back = vi.fn(),
    close = vi.fn(),
    pinned = ref(false)
  const app = createApp({
    render: () =>
      h(SidePanelContent, {
        title: 'Logs',
        canGoBack: true,
        pinned: pinned.value,
        'onUpdate:pinned': (value: boolean) => (pinned.value = value),
        onBack: back,
        onClose: close,
      }),
  })
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount('#app')
  try {
    expect(
      document.querySelector('aside[aria-label="Logs"] h2')?.textContent,
    ).toBe('Logs')
    for (const name of ['Back', 'Pin panel', 'Unpin panel', 'Close']) {
      const result = await agent.act({
        steps: [{ ref: name, action: 'press' }],
      })
      expect(result.ok).toBe(true)
      expect(
        document.querySelector('[aria-pressed]')?.getAttribute('aria-pressed'),
      ).toBe(String(name === 'Pin panel'))
    }
    expect(back).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})
