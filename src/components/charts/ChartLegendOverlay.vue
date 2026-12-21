<template>
  <div class="chart-controls-container">
    <div
      ref="controls"
      class="chart-controls tw:relative semi-transparent tw:border tw:border-solid tw:border-(--ui-border)"
      :style="chartControlsStyle"
    >
      <div
        ref="chartLegendContainer"
        :style="chartLegendContainerStyle"
        class="chart-legend-container tw:w-full overlay"
      >
        <div
          ref="chartLegend"
          class="chart-legend overlay tw:flex tw:flex-col tw:items-start"
          :class="{ 'require-expand': requiresExpand }"
        >
          <ChartLegendItem
            v-for="tag in tags"
            :key="tag.id"
            :tag="tag"
            overlay
            @toggle="toggleLine(tag, $event)"
          />
        </div>
      </div>
      <UiIconButton
        v-show="requiresExpand"
        :icon="expandIcon"
        size="sm"
        :label="expanded ? 'Collapse legend' : 'Expand legend'"
        :aria-expanded="expanded"
        class="tw:absolute!"
        :style="expandButtonStyle"
        @click="onToggleExpand()"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import ChartLegendItem from './ChartLegendItem.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed } from 'vue'
import type { Tag } from '@/lib/charts/tags'
import { useChartLegend, type ChartLegendProps } from './useChartLegend'

const props = defineProps<ChartLegendProps>()

const emit = defineEmits<{
  toggleLine: [tag: Tag, event: MouseEvent | KeyboardEvent]
}>()

const { height, legendHeight, requiresExpand, expanded, onToggleExpand } =
  useChartLegend(props, 26)

function toggleLine(tag: Tag, event: MouseEvent | KeyboardEvent) {
  tag.disabled = !tag.disabled
  emit('toggleLine', tag, event)
}

const chipMargin = 8
const chartControlsStyle = computed(() => {
  const { left = 0, right = 0, top = 0, bottom = 0 } = props.margin
  const offset = chipMargin

  const maxHeight =
    expanded.value || !requiresExpand.value
      ? `min(${legendHeight.value + 2}px, calc(100% - ${top + bottom}px))`
      : `${height.value + 2}px`

  const marginRight = right ? `${right + offset}px` : undefined
  const marginLeft = left ? `${left + offset}px` : undefined
  const marginTop = `${top + offset}px`
  const marginBottom = `${bottom + offset}px`

  const justifySelf = props.settings.placement.includes('right')
    ? 'flex-end'
    : 'flex-start'

  const alignSelf = props.settings.placement.includes('lower')
    ? 'flex-end'
    : 'flex-start'

  return {
    height: expanded.value ? maxHeight : undefined,
    marginRight,
    marginLeft,
    marginTop,
    marginBottom,
    width: 'min-content',
    alignSelf,
    justifySelf,
  }
})

const expandButtonStyle = computed(() => {
  return {
    bottom: '0px',
    right: '0px',
    height: '26px',
    width: '26px',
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
    height: expanded.value ? '100%' : `${height.value}px`,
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

.chart-legend.overlay.require-expand {
  padding-right: 26px;
}

.semi-transparent {
  background-color: color-mix(in srgb, var(--ui-surface) 90%, transparent);
}

.chart-legend-container.overlay {
  margin-left: 0;
}
</style>
