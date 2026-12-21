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
            <UiTooltip
              v-for="tag in tags"
              :key="tag.id"
              :text="tag.tooltip"
              :disabled="!tag.tooltip"
            >
              <template #activator="{ props: trigger }">
                <UiButton
                  v-bind="trigger"
                  class="tw:max-w-full tw:data-disabled:opacity-100! tw:[&>span]:min-w-0"
                  size="sm"
                  :aria-pressed="!tag.disabled"
                  :variant="tag.disabled ? 'text' : 'tonal'"
                  @click="toggleLine(tag, $event)"
                  :disabled="!tag.interactive"
                >
                  <div
                    v-if="tag.legendSvg"
                    class="legend-symbol tw:me-2"
                    :class="{ hidden: tag.disabled }"
                    v-html="tag.legendSvg"
                  />

                  <span class="tw:truncate">{{ tag.name }}</span>
                </UiButton>
              </template>
            </UiTooltip>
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
  </div>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import type { ChartMargin } from '@/lib/charts/types/TimeSeriesChartProps'
import type { Tag } from '@/lib/charts/tags'
import { onClickOutside, useElementSize, useToggle } from '@vueuse/core'
import { computed, useTemplateRef, watch } from 'vue'
import type { ChartsSettings } from '@/lib/topology/componentSettings'

interface Props {
  tags: Tag[]
  margin: ChartMargin
  settings:
    | ChartsSettings['timeSeriesChart']['legend']
    | ChartsSettings['verticalProfileChart']['legend']
}

const props = defineProps<Props>()

const emit = defineEmits<{
  toggleLine: [tag: Tag, event: MouseEvent | KeyboardEvent]
}>()

const numberOfLines = computed(() => {
  const minLines =
    props.settings.minNumberOfLines === 'All'
      ? props.tags.length
      : Math.min(
          +props.settings.minNumberOfLines,
          Math.max(props.tags.length, +props.settings.minNumberOfLines),
        )
  const maxLines =
    props.settings.maxNumberOfLines === 'All'
      ? Math.max(props.tags.length, minLines)
      : Math.min(
          +props.settings.maxNumberOfLines,
          Math.max(props.tags.length, +props.settings.maxNumberOfLines),
        )
  return props.tags.length >= maxLines ? maxLines : minLines
})

const height = computed(() => {
  const chipHeight = 34
  return numberOfLines.value * chipHeight
})

const heightStyle = computed(() => {
  return `${height.value}px`
})

const controls = useTemplateRef('controls')
onClickOutside(controls, onOutsideClick)
const chartLegend = useTemplateRef('chartLegend')
const chartLegendContainer = useTemplateRef('chartLegendContainer')
const { height: legendHeight } = useElementSize(chartLegend)
const requiresExpand = computed(
  () => height.value && legendHeight.value > height.value,
)

watch(requiresExpand, () => {
  if (!requiresExpand.value) {
    toggleExpand(false)
  }
})

const [expanded, toggleExpand] = useToggle(false)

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

function onOutsideClick() {
  if (expanded.value) {
    onToggleExpand()
  }
}

function onToggleExpand() {
  toggleExpand()
  if (chartLegendContainer.value) {
    chartLegendContainer.value.scrollTop = 0
  }
}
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

.legend-symbol {
  display: flex;
  align-items: center;
  justify-content: center;
}

.hidden {
  opacity: 0;
}
</style>
