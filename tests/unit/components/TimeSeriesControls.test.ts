// @vitest-environment jsdom
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import { createApp, h, nextTick } from 'vue'
import { expect, test, vi } from 'vitest'
import ThresholdsButton from '@/components/thresholds/ThresholdsButton.vue'
import ChartLegend from '@/components/charts/ChartLegend.vue'
import ChartLegendOverlay from '@/components/charts/ChartLegendOverlay.vue'

vi.mock('@/stores/warningLevels', () => ({
  useWarningLevelsStore: () => ({ warningLevels: [], crossings: [] }),
}))

test('an agent can activate the thresholds button', async () => {
  const onClick = vi.fn()
  const agent = createAgent()
  const app = createApp(() => h(ThresholdsButton, { active: true, onClick }))
  app.use(createI18n({ legacy: false, locale: 'en' }))
  app.mount(document.body.appendChild(document.createElement('div')))
  try {
    await nextTick()
    await agent.act({ steps: [{ ref: 'Thresholds button', action: 'press' }] })
    expect(onClick).toHaveBeenCalledOnce()
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})

test.each([ChartLegend, ChartLegendOverlay])(
  'legend toggles only interactive lines',
  async (legend) => {
    const onToggleLine = vi.fn()
    const tags = ['Level', 'Reference'].map((name, id) => ({
      name,
      id,
      interactive: id === 0,
      disabled: false,
    }))
    const app = createApp(legend, {
      tags,
      margin: {},
      settings: {
        placement: 'above chart',
        minNumberOfLines: 1,
        maxNumberOfLines: 2,
      },
      onToggleLine,
    })
    app.use(createI18n({ legacy: false, locale: 'en' }))
    app.mount(document.body.appendChild(document.createElement('div')))
    try {
      const buttons = document.querySelectorAll<HTMLButtonElement>(
        'button[aria-pressed]',
      )
      buttons[0].click()
      buttons[1].click()
      await nextTick()
      expect(tags.map((tag) => tag.disabled)).toEqual([true, false])
      expect(onToggleLine).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
      document.body.replaceChildren()
    }
  },
)
