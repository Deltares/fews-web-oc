// @vitest-environment jsdom
import { createApp, defineComponent, h, type App } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import AnalysisPlotChart from '@/components/analysis/AnalysisPlotChart.vue'

const chart = vi.hoisted(() => ({
  getSvgElement: vi.fn(),
  exportImage: vi.fn(),
  mounted: vi.fn(),
}))
const getCustomStyleSheet = vi.hoisted(() => vi.fn())

vi.mock('@/components/analysis/AnalysisChartCard.vue', () => ({
  default: defineComponent({
    emits: ['save-as-image'],
    setup(_, { slots, emit }) {
      return () =>
        h('div', [
          h('button', { onClick: () => emit('save-as-image') }),
          slots.default?.(),
        ])
    },
  }),
}))
vi.mock('@/components/analysis/AnalysisChartEdit.vue', () => ({
  default: { render: () => null },
}))
vi.mock('@/components/charts/TimeSeriesChartSwitch.vue', () => ({
  default: defineComponent({
    setup(_, { expose }) {
      expose(chart)
      chart.mounted()
      return () => null
    },
  }),
}))
// The export of the v4 chart; that of v5 is in AnalysisPlotChartImage.test.ts
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({ chartEngine: 'v4' }),
}))
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({ getCustomStyleSheet }),
}))
vi.mock('@/lib/display', () => ({ getSubplotWithDomain: () => ({}) }))

let app: App

afterEach(() => {
  app.unmount()
  vi.resetAllMocks()
})

/** Exports the chart and waits until the export has stopped */
async function exportChart() {
  const container = document.createElement('div')
  const errors = vi.fn()
  app = createApp({
    render: () =>
      h(AnalysisPlotChart, {
        chart: { title: 'Levels' } as never,
        config: { id: 'levels', title: '', series: [] },
        series: {},
        settings: { charts: {} } as never,
      }),
  })
  app.config.errorHandler = errors
  app.mount(container)
  container.querySelector('button')!.click()
  const rendering = () => container.querySelector('.render-chart-container')
  // The chart that is shown, and the hidden one to export
  await vi.waitFor(() => expect(chart.mounted).toHaveBeenCalledTimes(2))
  await vi.waitFor(() => expect(rendering()).toBeNull())
  return errors
}

describe('AnalysisPlotChart export', () => {
  it('removes the hidden chart when it has no SVG', async () => {
    chart.getSvgElement.mockReturnValue(null)
    await exportChart()
    expect(chart.exportImage).not.toHaveBeenCalled()
  })

  it('removes the hidden chart when it has no legend to export', async () => {
    chart.getSvgElement.mockReturnValue(document.createElement('svg'))
    await exportChart()
    expect(chart.exportImage).toHaveBeenCalled()
  })

  it('removes the hidden chart when the export fails', async () => {
    const error = new Error('no image')
    chart.getSvgElement.mockImplementation(() => {
      throw error
    })
    const errors = await exportChart()
    expect(errors.mock.calls[0][0]).toBe(error)
  })
})
