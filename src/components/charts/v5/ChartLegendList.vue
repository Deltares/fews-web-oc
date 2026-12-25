<template>
  <div
    v-if="time !== undefined || sharedUnit"
    class="tw:mb-1 tw:flex tw:justify-between tw:gap-4 tw:px-2 tw:text-muted"
  >
    <span>{{ time === undefined ? '' : d(time, 'dateTime') }}</span>
    <span>{{ sharedUnit }}</span>
  </div>
  <UiToolbarItems
    :label="t('charts.series')"
    orientation="vertical"
    class="tw:flex! tw:items-stretch! tw:gap-0!"
  >
    <div
      v-for="item in items"
      :key="item.id"
      class="tw:flex tw:items-center"
      :data-legend-item="item.id"
    >
      <UiToolbarButtonBase
        :class="rowClasses"
        :disabled="!item.interactive"
        :aria-pressed="!item.hidden"
        @click="actions(item).onClick($event)"
        @keydown="actions(item).onKeydown($event)"
      >
        <SeriesSwatch
          :symbol="item.symbol"
          :class="{ 'tw:invisible': item.hidden }"
        />
        <span
          class="tw:min-w-0 tw:flex-1 tw:break-words"
          :class="{ 'tw:line-through': item.hidden }"
          >{{ item.name }}</span
        >
        <span
          v-if="values?.has(item.id)"
          class="tw:shrink-0 tw:text-end tw:tabular-nums"
          :class="
            values.get(item.id)?.state === 'value'
              ? 'tw:font-bold'
              : 'tw:text-muted'
          "
          >{{
            getText(values.get(item.id)!, sharedUnit ? '' : item.unit)
          }}</span
        >
      </UiToolbarButtonBase>
      <UiToolbarButton
        v-if="touch && item.interactive"
        size="sm"
        :label="t('charts.only')"
        :aria-label="t('charts.onlySeries', { name: item.name })"
        @click="emit('isolate', item.id)"
      />
    </div>
  </UiToolbarItems>
  <div
    class="tw:mt-1 tw:border-0 tw:border-t tw:border-solid tw:border-(--ui-border) tw:px-2 tw:pt-2 tw:text-muted"
  >
    {{ t(touch ? 'charts.legendHelpTouch' : 'charts.legendHelp') }}
  </div>
</template>

<script setup lang="ts">
/** All series of a chart with their full names and values, in a popover */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  UiToolbarButton,
  UiToolbarButtonBase,
  UiToolbarItems,
} from '@/components/ui/toolbar'
import { focusRingClasses } from '@/components/ui/button/variants'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue } from '@/lib/charts/v5/legendValues'
import SeriesSwatch from './SeriesSwatch.vue'
import { useLegendActions } from './useLegendActions'
import { useLegendValueText } from '@/lib/charts/v5/useLegendValueText'

const props = defineProps<{
  items: LegendItem[]
  values?: Map<string, LegendValue>
  /** The selected time in milliseconds */
  time?: number
  /** A finger has no Alt key, so each series gets a button instead */
  touch?: boolean
}>()

const emit = defineEmits<{ toggle: [id: string]; isolate: [id: string] }>()

const { t } = useI18n()
const { d } = useDisplayDateFormat()
const getText = useLegendValueText()

const sharedUnit = computed(() => {
  const [unit, ...others] = new Set(props.items.map((item) => item.unit))
  return others.length > 0 ? '' : unit
})

const actions = (item: LegendItem) =>
  useLegendActions(
    () => emit('toggle', item.id),
    () => emit('isolate', item.id),
  )

const rowClasses = [
  'tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-2 tw:min-h-(--ui-item-height) tw:px-2 tw:py-0.5',
  'tw:rounded-(--ui-radius-item) tw:border-0 tw:bg-transparent tw:text-inherit tw:text-start tw:font-normal',
  'tw:text-(length:--ui-font-size) tw:leading-snug tw:cursor-pointer tw:hover:bg-(--ui-hover)',
  focusRingClasses(),
].join(' ')
</script>
