<template>
  <section
    v-if="report && report.levels.length > 0"
    class="tw:mt-1 tw:border-0 tw:border-t tw:border-solid tw:border-(--ui-border) tw:px-2 tw:pt-2 tw:leading-snug"
    :aria-labelledby="headingId"
    data-level-passages
  >
    <h3
      :id="headingId"
      class="tw:m-0 tw:text-(length:--ui-font-size) tw:font-medium"
    >
      {{ t('charts.passages.heading') }}
    </h3>
    <p class="tw:m-0 tw:text-muted">{{ periodText }}</p>
    <ul class="tw:m-0 tw:list-none tw:p-0">
      <li
        v-for="level in report.levels"
        :key="level.id"
        class="tw:mt-1"
        data-level
      >
        <span class="tw:font-medium">{{
          [level.value, level.name].filter(Boolean).join(' ')
        }}</span
        >:
        <ul v-if="level.above.length > 0" class="tw:m-0 tw:list-none tw:ps-3">
          <li v-for="series in level.above" :key="series.id">
            {{ getAboveText(series) }}
          </li>
        </ul>
        <span
          v-if="level.above.length > 0"
          class="tw:block tw:ps-3 tw:text-muted"
          >{{ getOthersText(level) }}</span
        >
        <span v-else class="tw:text-muted">{{ getOthersText(level) }}</span>
      </li>
    </ul>
    <p v-if="report.imprecision" class="tw:m-0 tw:mt-1 tw:text-muted">
      {{
        t('charts.passages.imprecise', {
          duration: formatHours(report.imprecision),
        })
      }}
    </p>
    <!-- FEWS does not count a crossing outside the season of a threshold, and
         the series do not say which season that is -->
    <p class="tw:m-0 tw:mt-1 tw:text-muted">
      {{ t('charts.passages.seasons') }}
    </p>
  </section>
</template>

<script setup lang="ts">
/**
 * When which series is above a level, below the levels in the list of the
 * legend. Worked out while that list is open, from what the chart draws.
 */
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type {
  LeftOut,
  LevelPassages,
  LevelReport,
  SeriesAbove,
} from '@/lib/charts/v5/levelReport'

const props = defineProps<{ getReport: () => LevelReport | undefined }>()

const { t, n } = useI18n()
const { d } = useDisplayDateFormat()
const headingId = useId()

const report = computed(() => props.getReport())

const format = (time: number | Date) => d(time, 'shortDateTime')

const periodText = computed(() => {
  const [start, end] = report.value?.period ?? []
  return start && end
    ? t('charts.passages.period', { start: format(start), end: format(end) })
    : t('charts.passages.loadedOnly')
})

function getStartText(series: SeriesAbove): string {
  if (series.isFromPeriodStart) return t('charts.passages.fromPeriodStart')
  const time = format(series.start!)
  return series.startsAbove
    ? t('charts.passages.fromFirstValue', { time })
    : t('charts.passages.from', { time })
}

function getEndText(series: SeriesAbove): string {
  if (series.isUntilPeriodEnd) return t('charts.passages.untilPeriodEnd')
  const time = format(series.end!)
  return series.endsAbove && series.passages === 1
    ? t('charts.passages.untilLastValue', { time })
    : t('charts.passages.until', { time })
}

/** All digits that FEWS gives, so it is the value that the overview has */
const PRECISION = 7

function getAboveText(series: SeriesAbove): string {
  const more = series.passages - 1
  return [
    `${series.name}: ${getStartText(series)} ${getEndText(series)}`,
    ...(more > 0 ? [t('charts.passages.more', { count: more })] : []),
    t('charts.passages.max', {
      value: Number(series.max.toPrecision(PRECISION)),
      time: format(series.maxTime),
    }),
    ...(series.hasGaps ? [t('charts.passages.gaps')] : []),
  ].join(', ')
}

const LEFT_OUT: LeftOut[] = [
  'loading',
  'failed',
  'noValues',
  'hidden',
  'ensemble',
  'area',
  'otherLevels',
]

/** The other series, each of them counted once */
function getOthersText(level: LevelPassages): string {
  const { above, below, notAbove, hasGaps, leftOut } = level
  const others = above.length > 0 ? 'Others' : ''
  const compared = [
    ...(below > 0 ? [t(`charts.passages.below${others}`, below)] : []),
    ...(notAbove > 0 ? [t('charts.passages.notAbove', notAbove)] : []),
  ].join(', ')
  return [
    ...(compared
      ? [hasGaps ? `${compared} (${t('charts.passages.gaps')})` : compared]
      : []),
    ...LEFT_OUT.flatMap((reason) => {
      const count = leftOut[reason]
      return count ? [t(`charts.passages.leftOut.${reason}`, count)] : []
    }),
  ].join(' · ')
}

const HOUR = 3_600_000

function formatHours(duration: number): string {
  const unit = duration < HOUR ? 'minute' : 'hour'
  const count = Math.ceil(duration / (duration < HOUR ? HOUR / 60 : HOUR))
  return n(count, { style: 'unit', unit, unitDisplay: 'short' })
}
</script>
