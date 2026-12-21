<template>
  <div v-if="numberOfLines > 0 && tags.length" class="chart-controls-container">
    <div
      ref="controls"
      class="chart-controls tw:relative semi-transparent tw:border tw:border-solid tw:border-(--ui-border)"
      :style="chartControlsStyle"
    >
      <UiButton
        v-if="collapsible && !expanded"
        size="sm"
        prepend-icon="mdi-format-list-bulleted"
        :aria-label="t('charts.expandLegend')"
        aria-expanded="false"
        @click="toggle"
      >
        {{ t('charts.legend') }}
        <span class="tw:text-muted tw:tabular-nums">{{ countLabel }}</span>
      </UiButton>
      <template v-else>
        <div
          ref="chartLegendContainer"
          class="tw:w-full tw:overflow-auto"
          :class="{ 'tw:pe-7': collapsible }"
        >
          <div ref="chartLegend" class="tw:flex tw:flex-col tw:items-start">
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
          v-if="collapsible"
          icon="mdi-close"
          size="sm"
          :label="t('charts.collapseLegend')"
          aria-expanded="true"
          class="tw:absolute! tw:end-0 tw:top-0"
          @click="toggle"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * A legend on top of the plot. When it has more entries than the configured
 * number of lines it starts as a button, so it does not cover the data to show
 * only some of the entries.
 */
import ChartLegendItem from './ChartLegendItem.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed, nextTick, type CSSProperties } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Tag } from '@/lib/charts/tags'
import { useChartLegend, type ChartLegendProps } from './useChartLegend'

const props = defineProps<ChartLegendProps>()

const emit = defineEmits<{
  toggleLine: [tag: Tag, event: MouseEvent | KeyboardEvent]
}>()

const { t } = useI18n()
const { controls, numberOfLines, expanded, onToggleExpand } = useChartLegend(
  props,
  26,
)

const collapsible = computed(() => props.tags.length > numberOfLines.value)

const countLabel = computed(() => {
  const total = props.tags.length
  const visible = props.tags.filter((tag) => !tag.disabled).length
  return visible === total ? `${total}` : `${visible}/${total}`
})

async function toggle() {
  onToggleExpand()
  // The pressed button is replaced by the other one, keep the focus
  await nextTick()
  controls.value
    ?.querySelector<HTMLButtonElement>('button[aria-expanded]')
    ?.focus()
}

function toggleLine(tag: Tag, event: MouseEvent | KeyboardEvent) {
  tag.disabled = !tag.disabled
  emit('toggleLine', tag, event)
}

const offset = 8
const chartControlsStyle = computed<CSSProperties>(() => {
  const { left = 0, right = 0, top = 0, bottom = 0 } = props.margin
  const { placement } = props.settings

  return {
    maxHeight: `calc(100% - ${top + bottom + 2 * offset}px)`,
    marginRight: right ? `${right + offset}px` : undefined,
    marginLeft: left ? `${left + offset}px` : undefined,
    marginTop: `${top + offset}px`,
    marginBottom: `${bottom + offset}px`,
    width: 'max-content',
    justifySelf: placement.includes('right') ? 'flex-end' : 'flex-start',
    alignSelf: placement.includes('lower') ? 'flex-end' : 'flex-start',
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
  border-radius: var(--ui-radius-control);
}

.semi-transparent {
  background-color: color-mix(in srgb, var(--ui-surface) 90%, transparent);
}
</style>
