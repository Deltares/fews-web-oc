<template>
  <div class="tw:relative">
    <div class="tw:flex-none" :style="{ height: heightStyle }" />
    <div class="chart-controls-container">
      <div
        ref="controls"
        class="chart-controls tw:relative semi-transparent"
        :style="chartControlsStyle"
        :class="{ 'tw:shadow-overlay': expanded }"
      >
        <div
          ref="chartLegendContainer"
          :style="chartLegendContainerStyle"
          class="chart-legend-container tw:w-full"
        >
          <div
            ref="chartLegend"
            class="chart-legend tw:flex tw:flex-wrap tw:gap-1"
            :class="{ 'require-expand': requiresExpand }"
          >
            <ChartLegendItem
              v-for="tag in tags"
              :key="tag.id"
              :tag="tag"
              @toggle="toggleLine(tag, $event)"
            />
          </div>
        </div>
        <UiIconButton
          v-show="requiresExpand"
          :icon="expandIcon"
          size="sm"
          :label="t(expanded ? 'charts.collapseLegend' : 'charts.expandLegend')"
          :aria-expanded="expanded"
          class="tw:absolute!"
          :style="expandButtonStyle"
          @click="onToggleExpand()"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ChartLegendItem from './ChartLegendItem.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Tag } from '@/lib/charts/tags'
import { useChartLegend, type ChartLegendProps } from './useChartLegend'

const props = defineProps<ChartLegendProps>()

const emit = defineEmits<{
  toggleLine: [tag: Tag, event: MouseEvent | KeyboardEvent]
}>()

const { t } = useI18n()

const { height, legendHeight, requiresExpand, expanded, onToggleExpand } =
  useChartLegend(props, 34)
const heightStyle = computed(() => `${height.value}px`)

function toggleLine(tag: Tag, event: MouseEvent | KeyboardEvent) {
  tag.disabled = !tag.disabled
  emit('toggleLine', tag, event)
}

const chipMargin = 8
const chartControlsStyle = computed(() => {
  const { left = 0, right = 0 } = props.margin

  const maxHeight =
    expanded.value || !requiresExpand.value
      ? `${legendHeight.value + 2}px`
      : `${height.value + 2}px`

  const marginRight = right ? `${right - chipMargin}px` : undefined
  const marginLeft = left ? `${left - chipMargin}px` : undefined
  const width = `calc(100% - ${marginRight ?? 0} - ${marginLeft ?? 0})`

  const alignSelf = props.settings.placement.includes('under')
    ? 'flex-end'
    : 'flex-start'

  return {
    minHeight: heightStyle.value,
    height: expanded.value ? maxHeight : undefined,
    marginRight,
    marginLeft,
    width,
    alignSelf,
    justifySelf: 'flex-start',
  }
})

const expandButtonStyle = computed(() => {
  return {
    height: '32px',
    width: '32px',
    bottom: '0px',
    right: '0px',
  }
})

const expandIcon = computed(() => {
  const isLower =
    props.settings.placement.includes('lower') ||
    props.settings.placement.includes('under')
  if (isLower) {
    return expanded.value ? 'mdi-chevron-down' : 'mdi-chevron-up'
  } else {
    return expanded.value ? 'mdi-chevron-up' : 'mdi-chevron-down'
  }
})

const chartLegendContainerStyle = computed(() => {
  return {
    height: expanded.value ? '100%' : heightStyle.value,
    overflow: expanded.value ? 'auto' : 'hidden',
    marginBottom: props.settings.placement.includes('under')
      ? '2px'
      : undefined,
  }
})
</script>

<style scoped>
.chart-controls-container {
  display: grid;
  position: absolute;
  top: 0px;
  flex: 0 0 auto;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.chart-controls {
  display: flex;
  pointer-events: auto;
  overflow: hidden;
  z-index: 10;
}

.chart-legend {
  margin-top: 2px;
}

.chart-legend.require-expand {
  padding-right: 28px;
}

.semi-transparent {
  background-color: color-mix(in srgb, var(--ui-surface) 90%, transparent);
}

.chart-legend-container {
  max-height: 100%;
  margin-left: v-bind(chipMargin + 'px');
}
</style>
