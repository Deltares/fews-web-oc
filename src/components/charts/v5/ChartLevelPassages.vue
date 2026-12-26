<template>
  <section
    v-if="report && report.passages.length > 0"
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
        v-for="level in report.passages"
        :key="level.levels[0].id"
        class="tw:mt-1"
        data-level
      >
        <span class="tw:font-medium">{{ getLevelNames(level) }}</span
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
    <p
      v-if="report.withoutLevels.length > 0"
      class="tw:m-0 tw:mt-1 tw:text-muted"
      data-without-levels
    >
      {{ t('charts.passages.withoutLevels', { names: shownNames }) }}
      <UiButton
        v-if="hiddenNames > 0"
        variant="text"
        size="sm"
        class="tw:-my-1"
        :aria-expanded="showAllNames"
        :aria-label="
          showAllNames
            ? t('charts.passages.fewerNames')
            : t('charts.passages.moreNames', hiddenNames)
        "
        @click="showAllNames = !showAllNames"
        >{{ showAllNames ? '−' : `+${hiddenNames}` }}</UiButton
      >
    </p>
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
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type {
  LeftOut,
  LevelPassages,
  LevelReport,
  SeriesAbove,
  SeriesPartly,
} from '@/lib/charts/v5/levelReport'

const props = defineProps<{ getReport: () => LevelReport | undefined }>()

const { t, n, locale } = useI18n()
const { d } = useDisplayDateFormat()
const headingId = useId()

const report = computed(() => props.getReport())

const format = (time: number | Date) => d(time, 'shortDateTime')

/** Names can be long: a few lines at most, also on a phone */
const MAX_NAMES = 3
const showAllNames = ref(false)
const hiddenNames = computed(
  () => (report.value?.withoutLevels.length ?? 0) - MAX_NAMES,
)
const shownNames = computed(() => {
  const names = report.value?.withoutLevels ?? []
  return (showAllNames.value ? names : names.slice(0, MAX_NAMES)).join(', ')
})

function getLevelNames({ levels }: LevelPassages): string {
  return new Intl.ListFormat(locale.value).format(
    levels.map(({ value, name }) => [value, name].filter(Boolean).join(' ')),
  )
}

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
  const time = format(series.end!)
  return series.endsAbove && series.passages === 1
    ? getLastEndText(series)
    : t('charts.passages.until', { time })
}

/** The end of a time above that the values do not show the end of */
function getLastEndText(series: SeriesAbove): string {
  return series.isUntilPeriodEnd
    ? t('charts.passages.untilPeriodEnd')
    : t('charts.passages.untilLastValue', { time: format(series.last) })
}

/** The times above after the first one, with the last when that has no end */
function getMoreText(series: SeriesAbove): string[] {
  const count = series.passages - 1
  if (count === 0) return []
  if (!series.endsAbove) return [t('charts.passages.more', { count })]
  const values = {
    time: format(series.lastStart!),
    until: getLastEndText(series),
  }
  return count === 1
    ? [t('charts.passages.again', values)]
    : [
        t('charts.passages.more', { count }),
        t('charts.passages.lastFrom', values),
      ]
}

/** What is not known: nothing is said of the time without values */
function getValuesText({ valuesFrom, valuesUntil }: SeriesAbove): string[] {
  return [
    ...(valuesFrom === undefined
      ? []
      : [t('charts.passages.valuesFrom', { time: format(valuesFrom) })]),
    ...(valuesUntil === undefined
      ? []
      : [t('charts.passages.valuesUntil', { time: format(valuesUntil) })]),
  ]
}

/** All digits that FEWS gives, so it is the value that the overview has */
const PRECISION = 7

function getAboveText(series: SeriesAbove): string {
  return [
    `${series.name}: ${getStartText(series)} ${getEndText(series)}`,
    ...getMoreText(series),
    t('charts.passages.max', {
      value: Number(series.max.toPrecision(PRECISION)),
      time: format(series.maxTime),
    }),
    ...getValuesText(series),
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

const withGaps = (text: string, hasGaps: boolean) =>
  hasGaps ? `${text} (${t('charts.passages.gaps')})` : text

/** Below or not above, only as far as the values of these series go */
function getPartlyText(partly: SeriesPartly): string {
  const { names, isBelow, hasGaps, from, until } = partly
  let range = 'partlyUntil'
  if (from !== undefined) range = until === undefined ? 'partlyFrom' : 'partly'
  const text = t(`charts.passages.${range}`, {
    names: names.join(', '),
    state: t(`charts.passages.${isBelow ? 'isBelow' : 'isNotAbove'}`),
    from: from === undefined ? '' : format(from),
    until: until === undefined ? '' : format(until),
  })
  return withGaps(text, hasGaps)
}

/** The other series, each of them once */
function getOthersText(level: LevelPassages): string {
  const { above, below, notAbove, partly, hasGaps, leftOut } = level
  const others = above.length > 0 ? 'Others' : ''
  const more = partly
    .slice(MAX_NAMES)
    .reduce((count, { names }) => count + names.length, 0)
  const compared = [
    ...(below > 0 ? [t(`charts.passages.below${others}`, below)] : []),
    ...(notAbove > 0 ? [t('charts.passages.notAbove', notAbove)] : []),
  ].join(', ')
  return [
    ...(compared ? [withGaps(compared, hasGaps)] : []),
    ...partly.slice(0, MAX_NAMES).map(getPartlyText),
    ...(more > 0 ? [t('charts.passages.partlyMore', more)] : []),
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
