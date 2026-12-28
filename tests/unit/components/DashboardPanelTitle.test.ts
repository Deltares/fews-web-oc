// @vitest-environment jsdom
import { createApp, defineComponent, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import DashboardPanelTitle from '@/components/dashboard/DashboardPanelTitle.vue'
import en from '@/locales/en.json'
import { provideDashboardPanel } from '@/services/useDashboardPanel'

let unmount = () => {}
afterEach(() => unmount())

function mountTitle(width: number, side?: string) {
  const Panel = defineComponent(() => {
    provideDashboardPanel({
      panelId: 'panel',
      description: { typeName: 'Map' },
      headingId: 'heading',
      width: ref(width),
    })
    return () =>
      h(DashboardPanelTitle, {
        validTime: new Date('2026-01-05T10:00:00Z'),
        shownName: 'Map',
        side,
      })
  })
  const app = createApp(Panel)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  const host = document.createElement('div')
  app.mount(host)
  unmount = () => app.unmount()
  const time = host.querySelector('[data-testid="dashboard-panel-time"]')
  return [...(time?.children ?? [])].map((part) => part.textContent)
}

describe('DashboardPanelTitle', () => {
  it.each([300, 900])(
    'says of which picture the time is, %i px wide',
    (width) => {
      const plain = mountTitle(width)
      expect(plain).toHaveLength(2)
      unmount()
      expect(mountTitle(width, 'B')).toEqual(plain.map((text) => `B: ${text}`))
    },
  )
})
