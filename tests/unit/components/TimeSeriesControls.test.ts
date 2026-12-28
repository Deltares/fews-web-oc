// @vitest-environment jsdom
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import { createApp, h, nextTick } from 'vue'
import { expect, test, vi } from 'vite-plus/test'
import ThresholdsButton from '@/components/thresholds/ThresholdsButton.vue'
import en from '@/locales/en.json'
import ChartLegend from '@/components/charts/ChartLegend.vue'
import ChartLegendOverlay from '@/components/charts/ChartLegendOverlay.vue'

vi.mock('@/stores/warningLevels', () => ({
  useWarningLevelsStore: () => ({
    request: { status: 'ready', stale: false },
    locationCount: undefined,
    kind: 'noLevels',
  }),
}))
vi.mock('@/stores/topologyNodes', () => ({
  useTopologyNodesStore: () => ({ getNodeById: () => undefined }),
}))

test('an agent can activate the thresholds button', async () => {
  const onClick = vi.fn()
  const agent = createAgent()
  const app = createApp(() => h(ThresholdsButton, { active: true, onClick }))
  app.use(
    createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: {
          sidePanel: { thresholds: 'Thresholds overview' },
          thresholds: { noOwnLevels: 'No thresholds for this node itself' },
        },
      },
    }),
  )
  app.mount(document.body.appendChild(document.createElement('div')))
  try {
    await nextTick()
    await agent.act({
      steps: [{ ref: 'Thresholds overview', action: 'press' }],
    })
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

function mountOverlay(maxNumberOfLines: string) {
  const app = createApp(ChartLegendOverlay, {
    tags: ['Level', 'Reference', 'Forecast'].map((name) => ({
      name,
      id: name,
      interactive: true,
      disabled: name === 'Reference',
    })),
    margin: {},
    settings: {
      placement: 'upper right',
      minNumberOfLines: maxNumberOfLines,
      maxNumberOfLines,
    },
  })
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(document.body.appendChild(document.createElement('div')))
  const lines = () => document.querySelectorAll('button[aria-pressed]').length
  const button = (name: string) =>
    document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  return { app, lines, button }
}

test('an overlay legend that does not fit opens from a button and keeps the focus', async () => {
  const { app, lines, button } = mountOverlay('2')
  try {
    expect(lines()).toBe(0)
    expect(button('Expand legend')?.textContent).toContain('2/3')
    button('Expand legend')?.click()
    await vi.waitFor(() => expect(lines()).toBe(3))
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(button('Collapse legend')),
    )
    button('Collapse legend')?.click()
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(button('Expand legend')),
    )
    expect(lines()).toBe(0)
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})

test.each([
  ['All', 3],
  ['0', 0],
])('an overlay legend with %s lines has no button', (max, expected) => {
  const { app, lines, button } = mountOverlay(max)
  try {
    expect(lines()).toBe(expected)
    expect(button('Expand legend')).toBeNull()
  } finally {
    app.unmount()
    document.body.replaceChildren()
  }
})
