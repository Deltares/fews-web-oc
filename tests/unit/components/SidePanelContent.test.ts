// @vitest-environment jsdom
import { expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref, shallowRef } from 'vue'
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import PanelRefreshFooter from '@/components/sidepanel/PanelRefreshFooter.vue'
import de from '@/locales/de.json'
import en from '@/locales/en.json'
import { openSidePanelKey } from '@/components/sidepanel/openSidePanel'
import SidePanelContent from '@/components/sidepanel/SidePanelContent.vue'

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
        width: 400,
        canGoBack: true,
        pinned: pinned.value,
        'onUpdate:pinned': (value: boolean) => (pinned.value = value),
        onBack: back,
        onClose: close,
      }),
  })
  const openPanel = shallowRef(null)
  app.provide(openSidePanelKey, openPanel)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount('#app')
  try {
    expect(
      document.querySelector('aside[aria-label="Logs"] h2')?.textContent,
    ).toBe('Logs')
    expect(openPanel.value).toEqual({ defaultWidth: 400 })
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
    app.unmount()
    expect(openPanel.value).toBeNull()
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})

test('the refresh footer localizes the empty timestamp and calls refresh', async () => {
  const refresh = vi.fn()
  const app = createApp({
    render: () =>
      h(PanelRefreshFooter, {
        timestamp: null,
        loading: false,
        onRefresh: refresh,
      }),
  })
  app.use(createI18n({ legacy: false, locale: 'de', messages: { de } }))
  app.mount(document.body.appendChild(document.createElement('div')))
  try {
    expect(document.querySelector('footer')?.textContent).toContain(
      'Zuletzt aktualisiert: —',
    )
    const result = await agent.act({
      steps: [{ ref: 'Aktualisieren', action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(refresh).toHaveBeenCalledOnce()
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})
