// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { expect, it, vi } from 'vite-plus/test'
import AnalysisCorrelationChart from '@/components/analysis/AnalysisCorrelationChart.vue'
import type { ChartNotice } from '@/lib/charts/types/TimeSeriesChartProps'
import { i18n } from '@/plugins/i18n'

const state = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock('@/services/useCorrelationChartData', () => ({
  useCorrelationChartData: () => state.data,
}))
vi.mock('@/components/download/TimeSeriesFileDownloadComponent.vue', () => ({
  default: { render: () => null },
}))
const notices: (ChartNotice | undefined)[] = []
vi.mock('@/components/analysis/AnalysisPlotChart.vue', async () => {
  const { defineComponent, watchEffect } = await import('vue')
  return {
    default: defineComponent({
      props: { notice: { type: Object, default: undefined } },
      setup(props) {
        watchEffect(() => notices.push(props.notice as ChartNotice))
        return () => null
      },
    }),
  }
})

it('shows that a failed correlation is being loaded again', async () => {
  const isLoading = ref(false)
  state.data = {
    series: shallowRef({}),
    description: ref(),
    rSquared: ref(),
    hasRegressionFit: ref(false),
    errorState: ref({ type: 'error', message: 'failed' }),
    isLoading,
    reload: vi.fn(),
  }
  const app = createApp(
    defineComponent({
      render: () =>
        h(AnalysisCorrelationChart, {
          chart: { subplot: { items: [] } } as never,
          settings: {} as never,
          startTime: new Date(0),
          endTime: new Date(1),
        }),
    }),
  )
  app.use(i18n)
  app.mount(document.createElement('div'))
  expect(notices.at(-1)?.loading).toBeFalsy()

  isLoading.value = true
  await nextTick()
  await nextTick()

  expect(notices.at(-1)).toMatchObject({ type: 'error', loading: true })
  app.unmount()
})
