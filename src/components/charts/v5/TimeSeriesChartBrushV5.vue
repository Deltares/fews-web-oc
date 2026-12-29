<template>
  <div
    v-show="!plotError"
    ref="chartContainer"
    class="brush-chart-container"
  ></div>
</template>

<script setup lang="ts">
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import { brush, handleCache, ModifierKey } from '@deltares/fews-web-oc-charts'
import { useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { ChartsSettings } from '@/lib/topology/componentSettings'
import type { ChartGroup } from '@/lib/charts/types/TimeSeriesChartProps'
import { toPlotConfig } from '@/lib/charts/v5/toPlotConfig'
import { usePlot } from '@/lib/charts/v5/usePlot'
import { useSeriesStores } from '@/lib/charts/v5/useSeriesStores'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useTheme } from '@/services/useTheme'
import { useChartHandlers } from '@/services/useChartHandlers'
import { initializeV5TimeScale } from '@/services/useChartHandlers/v5'

interface Props {
  config: ChartConfig
  series: Record<string, Series>
  settings: ChartsSettings['timeSeriesChart']
  fullDomain: [Date, Date]
  group?: ChartGroup
  forecastLegend?: string
}

const props = defineProps<Props>()
// The brush selection follows the main time scale, which the main chart keeps
// in sync with this model; brushing writes to that scale directly
defineModel<[Date, Date]>('domain')
const chartGroup = props.group ?? useChartHandlers()
const sync = chartGroup.v5
const chartContainer = useTemplateRef<HTMLElement>('chartContainer')
const { locale } = useI18n()
const userSettings = useUserSettingsStore()
const interaction = brush({
  mode: 'x',
  modifier: ModifierKey.None,
  persistent: true,
  ...(sync ? { targets: { x: sync.timeScale } } : {}),
})
const stores = useSeriesStores(() => props.series)
const { name: chartTheme } = useTheme()

if (sync) {
  initializeV5TimeScale(sync, 'brushTimeScale', props.fullDomain)
}

const handles = handleCache()
function getPlotConfig() {
  return toPlotConfig(
    props.config,
    stores.value,
    props.settings,
    {
      domain: props.fullDomain,
      locale: locale.value,
      theme: chartTheme.value,
      colorContrast: userSettings.chartColorContrast,
      themeElement: chartContainer.value ?? undefined,
      sharedTimeScale: sync?.brushTimeScale,
      align: sync?.align,
      autoMargins: false,
      isBrush: true,
      forecastLegend: props.forecastLegend,
      plugins: [interaction],
      handles,
    },
    props.series,
  )
}
const { error: plotError } = usePlot(chartContainer, getPlotConfig)

watch(
  [locale, getAxisTimeZone],
  ([nextLocale, timeZone]) => {
    sync?.brushTimeScale.update({ locale: nextLocale, timeZone })
  },
  { immediate: true },
)

watch(
  () => props.fullDomain,
  (fullDomain) => {
    if (sync) {
      initializeV5TimeScale(sync, 'brushTimeScale', fullDomain)
    }
  },
)
</script>

<style scoped>
.brush-chart-container {
  --fews-chart-background: var(--canvas-fill);
  /* Hairline grid one step off the surface, like a divider. */
  --fews-chart-grid: var(--ui-border);
  --fews-chart-foreground: var(--ui-muted);
  --fews-chart-font-family: var(--font-family);
  --fews-chart-font-size: 14.4px;
  width: 100%;
  height: 60px;
  min-width: 0;
  overflow: hidden;
}

:deep([data-brush-handle]) {
  fill: #fff;
}
</style>
