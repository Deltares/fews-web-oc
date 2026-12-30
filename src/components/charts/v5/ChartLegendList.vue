<template>
  <div
    v-if="timeText !== undefined || sharedUnit"
    class="tw:mb-1 tw:flex tw:justify-between tw:gap-4 tw:px-2 tw:text-muted"
  >
    <span data-legend-list-time>{{ timeText }}</span>
    <span>{{ sharedUnit }}</span>
  </div>
  <UiToolbarItems
    :label="t('charts.series')"
    orientation="vertical"
    class="tw:flex! tw:items-stretch! tw:gap-0!"
  >
    <template v-for="row in rows" :key="row.id">
      <div
        v-if="row.heading"
        class="tw:ps-8 tw:pe-2 tw:py-0.5 tw:text-muted"
        data-legend-heading
      >
        {{ row.heading }}
      </div>
      <div
        class="tw:flex tw:items-center"
        :class="{ 'tw:ps-6': row.isLevel }"
        :data-legend-level="row.isLevel || undefined"
        :data-legend-item="row.id"
      >
        <UiToolbarButtonBase
          :class="rowClasses"
          :disabled="!row.interactive"
          :aria-pressed="!row.hidden"
          @click="actions(row).onClick($event)"
          @keydown="actions(row).onKeydown($event)"
        >
          <SeriesSwatch
            :symbol="row.symbol"
            :class="{ 'tw:invisible': row.hidden }"
          />
          <span
            class="tw:min-w-0 tw:flex-1 tw:break-words"
            :class="{ 'tw:line-through': row.hidden }"
            >{{ row.name }}</span
          >
          <span
            v-if="row.text"
            class="tw:shrink-0 tw:text-end tw:tabular-nums"
            :class="row.isValue ? 'tw:font-bold' : 'tw:text-muted'"
            >{{ row.text
            }}<span
              v-if="row.ownTime"
              class="tw:block tw:font-normal tw:text-muted"
              data-legend-own-time
              >{{ row.ownTime }}</span
            ></span
          >
        </UiToolbarButtonBase>
        <UiToolbarButton
          v-if="touch && row.interactive"
          size="sm"
          :label="t('charts.only')"
          :aria-label="t('charts.onlySeries', { name: row.name || row.text })"
          @click="emit('isolate', row.id)"
        />
      </div>
    </template>
  </UiToolbarItems>
  <ChartLevelPassages v-if="getLevelReport" :get-report="getLevelReport" />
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
import type { LegendItem } from '@/lib/charts/v5/legend'
import type { LegendValue } from '@/lib/charts/v5/legendValues'
import type { LevelReport } from '@/lib/charts/v5/levelReport'
import ChartLevelPassages from './ChartLevelPassages.vue'
import SeriesSwatch from './SeriesSwatch.vue'
import { useLegendActions } from './useLegendActions'
import { useLegendValueText } from '@/lib/charts/v5/useLegendValueText'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'

const props = defineProps<{
  items: LegendItem[]
  values?: Map<string, LegendValue>
  /** What the values are of: the selected time, or the place of a finger */
  timeText?: string
  /** A finger has no Alt key, so each series gets a button instead */
  touch?: boolean
  /** When the series are above the levels; only called while this is open */
  getLevelReport?: () => LevelReport | undefined
}>()

const emit = defineEmits<{ toggle: [id: string]; isolate: [id: string] }>()

const { t } = useI18n()
const { d } = useDisplayDateFormat()
const getText = useLegendValueText()

const sharedUnit = computed(() => {
  const [unit, ...others] = new Set(
    props.items.filter((item) => !item.levels).map((item) => item.unit),
  )
  return others.length > 0 ? '' : unit
})

interface Row extends Pick<LegendItem, 'id' | 'name' | 'symbol' | 'hidden'> {
  interactive: boolean
  text?: string
  isValue?: boolean
  /** Of a value that is of another time than the others */
  ownTime?: string
  /** One of the thresholds, below the row for all of them */
  isLevel?: boolean
  /** Above the first one: the group of these thresholds */
  heading?: string
}

const rows = computed(() =>
  props.items.flatMap((item): Row[] => {
    const value = props.values?.get(item.id)
    const row = {
      ...item,
      text: value && getText(value, sharedUnit.value ? '' : item.unit, true),
      ...(value?.state === 'value' && {
        isValue: true,
        ownTime:
          value.time === undefined ? undefined : d(value.time, 'shortDateTime'),
      }),
    }
    const levels = item.levels?.map(({ value: text, ...level }, index) => ({
      ...level,
      text,
      heading: index === 0 ? item.levelsHeading : undefined,
      interactive: item.interactive,
      isLevel: true,
    }))
    return [row, ...(levels ?? [])]
  }),
)

const actions = (item: Row) =>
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
