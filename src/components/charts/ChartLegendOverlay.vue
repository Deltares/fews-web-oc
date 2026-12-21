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
                variant="text"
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
  const chipHeight = 26
  return numberOfLines.value * chipHeight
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

.legend-symbol {
  display: flex;
  align-items: center;
  justify-content: center;
}

.overlay .hidden {
  opacity: 0;
}
</style>
