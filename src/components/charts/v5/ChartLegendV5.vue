<template>
  <div
    v-if="legend.items.length > 0 && maxRows > 0"
    ref="root"
    class="chart-legend"
    :class="
      overlay
        ? 'overlay tw:border tw:border-solid tw:border-(--ui-border) tw:bg-surface tw:rounded-control'
        : 'tw:relative tw:px-2 tw:py-0.5'
    "
  >
    <div
      v-if="legend.title && !collapsed"
      class="chart-legend-title tw:flex tw:min-w-0 tw:whitespace-pre tw:font-bold tw:leading-normal"
      :class="overlay ? 'tw:px-2' : { 'tw:pe-9': reserveCorner }"
      :title="legend.title"
    >
      <span class="tw:truncate">{{ title.start }}</span
      ><span v-if="title.end" class="tw:shrink-0">{{ ` ${title.end}` }}</span>
    </div>
    <UiToolbarItems
      ref="list"
      :label="legend.title ?? t('charts.legend')"
      :orientation="overlay ? 'vertical' : 'horizontal'"
      class="tw:flex! tw:min-w-0 tw:gap-1!"
      :class="
        overlay
          ? 'tw:items-start! tw:gap-0!'
          : ['tw:flex-wrap', { 'tw:pe-8': reserveCorner && !legend.title }]
      "
    >
      <ChartLegendEntry
        v-for="item in shownItems"
        :key="item.id"
        v-bind="entryProps(item)"
        :overlay="overlay"
        :max-width="onlyEntryWidth"
        @toggle="emit('toggle', item.id)"
        @isolate="emit('isolate', item.id)"
      />
      <UiPopover
        v-if="hasMore"
        v-model:open="open"
        :label="legend.title ?? t('charts.legend')"
        max-width="32rem"
        persistent
      >
        <template #activator="{ props: trigger }">
          <UiToolbarButton
            v-if="collapsed"
            v-bind="trigger"
            size="sm"
            prepend-icon="mdi-format-list-bulleted"
            data-legend-more
          >
            {{ t('charts.legend') }}
            <span class="tw:text-muted tw:tabular-nums">{{ countLabel }}</span>
          </UiToolbarButton>
          <UiToolbarButton
            v-else-if="hiddenCount === 0"
            v-bind="trigger"
            size="sm"
            variant="outlined"
            icon="mdi-format-list-bulleted"
            :label="t('charts.showAllSeries')"
            data-legend-more
          />
          <UiToolbarButton
            v-else
            v-bind="trigger"
            size="sm"
            variant="outlined"
            :aria-label="t('charts.moreSeries', { count: hiddenCount })"
            data-legend-more
            >+{{ hiddenCount }}</UiToolbarButton
          >
        </template>
        <ChartLegendList
          :items="legend.items"
          :values="values"
          :time="time"
          :touch="isTouch"
          @toggle="emit('toggle', $event)"
          @isolate="emit('isolate', $event)"
        />
      </UiPopover>
    </UiToolbarItems>
    <!-- The entries that have no room, only to know how wide they are -->
    <div v-if="!overlay" ref="measure" class="measure" aria-hidden="true">
      <ChartLegendEntry
        v-for="item in legend.items.slice(visibleCount)"
        :key="item.id"
        v-bind="entryProps(item)"
        measured
      />
      <span
        :class="buttonClasses('outlined', { size: 'sm' })"
        data-legend-more-size
        >+{{ legend.items.length }}</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The legend of a chart: the shared part of the names as title, and as many
 * whole entries as there is room for. The others are in a popover with all
 * series. Over the plot it is a list, or a button when that would be too high.
 */
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { buttonClasses } from '@/components/ui/button/variants'
import { UiPopover } from '@/components/ui/popover'
import { UiToolbarButton, UiToolbarItems } from '@/components/ui/toolbar'
import {
  countFittingEntries,
  splitName,
  type ChartLegendModel,
  type LegendItem,
} from '@/lib/charts/v5/legend'
import type { LegendValue } from '@/lib/charts/v5/legendValues'
import { useInputModality } from '@/services/useBreakpoints'
import { useDensity } from '@/services/useDensity'
import { getWidth } from '../fittedButton'
import ChartLegendEntry from './ChartLegendEntry.vue'
import ChartLegendList from './ChartLegendList.vue'

const props = defineProps<{
  legend: ChartLegendModel
  /** At the selected time; undefined without one */
  values?: Map<string, LegendValue>
  /** The characters of the longest value of each item */
  valueLengths: Map<string, number>
  /** Shows the values in the entries, as the plot does not */
  showValues?: boolean
  time?: number
  maxRows: number
  /** Changes with the width of the legend */
  width: number
  /** On the plot instead of next to it */
  overlay?: boolean
  /** Only a button, over a plot without room for the entries */
  collapsed?: boolean
  /** Leaves room for a button in the corner */
  reserveCorner?: boolean
}>()

const emit = defineEmits<{ toggle: [id: string]; isolate: [id: string] }>()

const { t } = useI18n()
const { name: density, isTouch: isTouchDensity } = useDensity()
const { coarsePointer } = useInputModality()

const root = useTemplateRef<HTMLElement>('root')
const measure = useTemplateRef<HTMLElement>('measure')
const open = ref(false)
const fittingCount = ref(Infinity)
const moreWidth = ref(0)

const isTouch = computed(() => isTouchDensity.value || coarsePointer.value)
/** Without an Alt key the popover is the way to show only one series */
const alwaysMore = computed(
  () =>
    isTouch.value &&
    props.legend.items.filter((item) => item.interactive).length > 1,
)
const visibleCount = computed(() => {
  const { length } = props.legend.items
  if (props.overlay) return props.collapsed ? 0 : length
  return Math.min(fittingCount.value, length)
})
const shownItems = computed(() =>
  props.legend.items.slice(0, visibleCount.value),
)
const hiddenCount = computed(
  () => props.legend.items.length - visibleCount.value,
)
const hasMore = computed(() => hiddenCount.value > 0 || alwaysMore.value)
const title = computed(() => splitName(props.legend.title ?? ''))
const countLabel = computed(() => {
  const total = props.legend.items.length
  const visible = props.legend.items.filter((item) => !item.hidden).length
  return visible === total ? `${total}` : `${visible}/${total}`
})
/** A single long entry leaves room for the button on its row */
const onlyEntryWidth = computed(() =>
  !props.overlay && hasMore.value && visibleCount.value === 1
    ? `calc(100% - ${moreWidth.value + 4}px)`
    : undefined,
)

function entryProps(item: LegendItem) {
  // The title has the unit when there is one
  const unit = props.legend.title === undefined ? item.unit : ''
  const length = props.valueLengths.get(item.id) ?? 0
  return {
    item,
    value: props.values?.get(item.id),
    unit,
    valueLength:
      props.showValues && length > 0
        ? length + (unit ? unit.length + 1 : 0)
        : undefined,
  }
}

function fit() {
  const list = root.value?.querySelector<HTMLElement>('[role="toolbar"]')
  const more = measure.value?.querySelector('[data-legend-more-size]')
  if (!list || !more) return
  const style = getComputedStyle(list)
  const available = list.clientWidth - Number.parseFloat(style.paddingInlineEnd)
  // Not laid out, e.g. next to a maximized chart
  if (available <= 0) return
  moreWidth.value = getWidth(more)
  fittingCount.value = countFittingEntries(
    [...root.value!.querySelectorAll('[data-legend-entry]')].map(getWidth),
    {
      moreWidth: moreWidth.value,
      gap: Number.parseFloat(style.columnGap) || 0,
      available,
      maxRows: props.maxRows,
      alwaysMore: alwaysMore.value,
    },
  )
}

onMounted(() => {
  fit()
  document.fonts?.addEventListener('loadingdone', fit)
})
onBeforeUnmount(() => document.fonts?.removeEventListener('loadingdone', fit))

// Not the values: their room is that of the longest one
watch(
  () => [
    props.legend.title,
    ...props.legend.items.flatMap((item) => [
      item.id,
      item.shortName,
      item.unit,
    ]),
    ...props.valueLengths.values(),
    props.showValues,
    props.maxRows,
    props.width,
    props.reserveCorner,
    props.overlay,
    density.value,
    alwaysMore.value,
  ],
  fit,
  { flush: 'post' },
)
</script>

<style scoped>
.measure {
  position: absolute;
  visibility: hidden;
  width: 0;
  height: 0;
  overflow: hidden;
}

.overlay {
  max-width: 100%;
  overflow: hidden;
}
</style>
