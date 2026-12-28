// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vite-plus/test'
import AnalysisPlotChart from '@/components/analysis/AnalysisPlotChart.vue'
import { i18n } from '@/plugins/i18n'
import { useUserSettingsStore } from '@/stores/userSettings'

const image = vi.hoisted(() => ({
  value: {} as {
    available: boolean
    canCopy: boolean
    copy: () => void
    save: () => void
  },
}))

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ query: {}, params: {} }),
}))
vi.mock('@/components/charts/TimeSeriesChartSwitch.vue', async () => {
  const { defineComponent } = await import('vue')
  return {
    default: defineComponent({
      setup(_props, { expose }) {
        expose({ getImage: () => image.value })
        return () => null
      },
    }),
  }
})
vi.mock('@/components/analysis/AnalysisChartEdit.vue', () => ({
  default: { render: () => null },
}))
vi.mock('@/components/analysis/AnalysisChartCard.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: { saveImage: Boolean, copyImage: Boolean, chart: Object },
      emits: ['copyImage', 'saveAsImage'],
      setup(props, { emit, slots }) {
        return () => [
          props.copyImage &&
            h('button', { onClick: () => emit('copyImage') }, 'copy'),
          props.saveImage &&
            h('button', { onClick: () => emit('saveAsImage') }, 'save'),
          slots.default?.(),
        ]
      },
    }),
  }
})

it('copies and saves the image of the v5 chart, when it has one', async () => {
  image.value = reactive({
    available: false,
    canCopy: true,
    copy: vi.fn(),
    save: vi.fn(),
  })
  const element = document.createElement('div')
  const app = createApp(
    defineComponent({
      render: () =>
        h(AnalysisPlotChart, {
          chart: { title: 'Chart' } as never,
          config: { series: [] } as never,
          series: {},
          settings: { charts: {} } as never,
        }),
    }),
  )
  const pinia = createPinia()
  app.use(pinia).use(i18n)
  const userSettings = useUserSettingsStore(pinia)
  expect(userSettings.chartEngine).toBe('v5')
  app.mount(element)
  await nextTick()
  const buttons = () =>
    Array.from(element.querySelectorAll('button'), (button) => button)
  expect(buttons()).toEqual([])

  image.value.available = true
  await nextTick()
  buttons().forEach((button) => button.click())

  expect(image.value.copy).toHaveBeenCalledOnce()
  expect(image.value.save).toHaveBeenCalledOnce()
  app.unmount()
})
