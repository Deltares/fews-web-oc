<template>
  <!-- It can scroll when there are many levels, so the keyboard has to get there.
       In a low window it leaves the lowest chart, its legend and the run line
       their 15.5rem, as the time axis is out of view otherwise. Of a table the
       first run is always in view -->
  <section
    ref="note"
    :tabindex="isScrollable ? 0 : -1"
    :aria-label="t(isPreviousRun ? 'previousRun.show' : 'runComparison.show')"
    :aria-busy="state.type === 'loading' || state.type === 'searching'"
    :class="
      several
        ? 'tw:max-h-[min(40%,max(7.25rem,100%-15.5rem))]'
        : 'tw:max-h-[min(40%,max(4rem,100%-15.5rem))]'
    "
    class="tw:@container tw:shrink-0 tw:overflow-auto tw:border-0 tw:border-t tw:border-solid tw:border-border tw:bg-surface tw:pb-1 tw:text-(length:--ui-font-size) tw:leading-snug tw:text-on-surface"
    data-testid="previous-run-note"
  >
    <!-- As wide as the table, so the text beside that can stay in view -->
    <div class="tw:w-max tw:min-w-full">
      <div
        class="tw:sticky tw:start-0 tw:flex tw:w-[100cqw] tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-2 tw:pt-1"
      >
        <span class="tw:font-medium">{{ heading }}</span>
        <UiSelect
          v-if="choices.length > 1"
          v-model="choice"
          :items="choices"
          :aria-label="
            t(isPreviousRun ? 'previousRun.of' : 'previousRun.series')
          "
          density="compact"
          class="tw:max-w-64 tw:flex-1 tw:basis-40"
        />
        <span v-if="ready" class="tw:text-muted">{{
          t('previousRun.range', {
            start: format(ready.comparison.start),
            end: format(ready.comparison.end),
          })
        }}</span>
        <!-- Always there, as readers only follow a region that they know. Not for
             the table, as all of that would be read after each zoom. What
             "Previous run" says, the run line reads out -->
        <div
          :aria-live="isPreviousRun ? undefined : 'polite'"
          :class="{ 'tw:w-full': ready }"
          data-testid="previous-run-result"
        >
          <template v-if="message">{{ message }}</template>
          <ul
            v-else-if="ready"
            class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-x-6 tw:p-0"
          >
            <li v-for="text in levelTexts" :key="text">{{ text }}</li>
            <li>{{ maximumText }}</li>
          </ul>
        </div>
        <UiButton
          v-if="canRetry"
          ref="retryButton"
          variant="text"
          size="sm"
          @click="emit('retry')"
          >{{ t('charts.tryAgain') }}</UiButton
        >
      </div>
      <RunComparisonTable v-if="table" v-bind="table" />
      <div
        v-if="!message && (remarks.length > 0 || caveats.length > 0)"
        class="tw:sticky tw:start-0 tw:w-[100cqw] tw:px-2"
      >
        <p v-if="remarks.length > 0" class="tw:m-0">
          {{ remarks.join(' ') }}
        </p>
        <p v-if="caveats.length > 0" class="tw:m-0 tw:text-muted">
          {{ caveats.join(' ') }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * What is different between two runs of a series, in words: when each is first
 * above a level, and how high each gets, in the time that both cover.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiSelect } from '@/components/ui/select'
import { formatHours } from '@/lib/charts/v5/formatHours'
import {
  toShownValue,
  type ComparedLevel,
  type LevelComparison,
  type RunMaximum,
  type RunPassage,
} from '@/lib/charts/v5/runComparison'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type {
  PreviousRunChoice,
  PreviousRunState,
} from '@/services/usePreviousRun'
import type { ComparedRun } from '@/lib/charts/v5/runsComparison'
import type { RunComparisonState } from '@/services/useRunComparison'
import RunComparisonTable, {
  type RunComparisonRow,
} from './RunComparisonTable.vue'

type SeveralRunsState = Extract<RunComparisonState, { type: 'several' }>

const props = defineProps<{
  /** Of the runs that are compared, or what "Previous run" has to say */
  state: RunComparisonState | PreviousRunState
  choices: PreviousRunChoice[]
  /** Some of the series are ensembles, which are not in the choices */
  hasEnsembles?: boolean
}>()
const emit = defineEmits<{ retry: [] }>()
const choice = defineModel<string>('choice')

const { t, n, locale } = useI18n()
const { d } = useDisplayDateFormat()
const format = (time: number) => d(time, 'shortDateTime')

const note = useTemplateRef<HTMLElement>('note')
const isScrollable = ref(false)
function updateScrollable() {
  const area = note.value
  isScrollable.value =
    !!area &&
    (area.scrollHeight > area.clientHeight ||
      area.scrollWidth > area.clientWidth)
}
useResizeObserver(note, updateScrollable)
// At its largest height another text does not resize it
watch(
  () => [props.state, props.choices],
  () => nextTick(updateScrollable),
)

// The button goes away when it is used: the focus stays in the note
const canRetry = computed(() => props.state.type === 'failed')
const retryButton = useTemplateRef<InstanceType<typeof UiButton>>('retryButton')
watch(canRetry, async () => {
  const button = retryButton.value?.$el as HTMLElement | undefined
  if (!button || button !== document.activeElement) return
  await nextTick()
  note.value?.focus({ preventScroll: true })
})

defineExpose({
  focus: () => note.value?.focus({ preventScroll: true }),
  hasFocus: () => !!note.value?.contains(document.activeElement),
})

/** Two runs are compared in sentences, more in a table */
const ready = computed(() =>
  props.state.type === 'two' ? props.state : undefined,
)
const several = computed(() =>
  props.state.type === 'several' ? props.state : undefined,
)
const PREVIOUS_RUN_TYPES = new Set<string>([
  'choice',
  'searching',
  'failed',
  'none',
  'unknownRun',
  'newerRun',
  'notInDisplay',
  'notInRun',
] satisfies PreviousRunState['type'][])
const isPreviousRun = computed(() => PREVIOUS_RUN_TYPES.has(props.state.type))

const heading = computed(() => {
  if (isPreviousRun.value) return t('previousRun.show')
  if (!ready.value) return t('runComparison.show')
  const [current, previous] = ready.value.runs
  const values = { run: current.title, other: previous.title }
  return t('runComparison.heading', values)
})
const message = computed(() => {
  const { state } = props
  switch (state.type) {
    case 'two':
    case 'several':
    case 'choice':
      return undefined
    case 'searching':
      return t('common.loading')
    case 'notInRun':
      return t('previousRun.state.notInRun', { series: state.series })
    case 'notLoaded':
      return t('runComparison.state.notLoaded', { run: state.run })
    default:
      return isPreviousRun.value
        ? t(`previousRun.state.${state.type}`)
        : t(`runComparison.state.${state.type}`)
  }
})

const withUnit = (value: number) =>
  [toShownValue(value), (ready.value ?? several.value)?.unit]
    .filter(Boolean)
    .join(' ')
/** The first of two runs is "current" and the second "previous" */
const getRunName = (name: 'current' | 'previous') =>
  ready.value!.runs[name === 'current' ? 0 : 1].name

const MINUTE = 60_000

/** "2 d 15 h", in real time, also when the clock changes in between */
function formatDuration(duration: number): string {
  const minutes = Math.round(Math.abs(duration) / MINUTE)
  const parts = [
    ['days', Math.floor(minutes / 1440)],
    ['hours', Math.floor(minutes / 60) % 24],
    ['minutes', minutes % 60],
  ] as const
  return parts
    .filter(([, count]) => count > 0)
    .map(([unit, count]) => t(`runLine.${unit}`, { n: count }))
    .join(' ')
}

/** A difference in words, which is of this run unless there is none */
interface DifferenceText {
  text: string
  isEqual: boolean
}

function getTimeTexts(difference: number | undefined): DifferenceText[] {
  if (difference === undefined) return []
  if (Math.abs(difference) < MINUTE)
    return [{ text: t('previousRun.sameTime'), isEqual: true }]
  const key = difference < 0 ? 'earlier' : 'later'
  const duration = formatDuration(difference)
  return [{ text: t(`previousRun.${key}`, { duration }), isEqual: false }]
}

function getValueText(difference: number): DifferenceText {
  if (difference === 0)
    return { text: t('previousRun.sameValue'), isEqual: true }
  const key = difference > 0 ? 'higher' : 'lower'
  const value = withUnit(Math.abs(difference))
  return { text: t(`previousRun.${key}`, { value }), isEqual: false }
}

/** " (this run 80 m higher, 2 d earlier)": says once which run it is about */
function inBrackets(differences: DifferenceText[]): string {
  if (differences.length === 0) return ''
  const first = differences.findIndex(({ isEqual }) => !isEqual)
  const texts = differences.map(({ text }, index) =>
    index === first
      ? t('previousRun.thisRun', {
          run: getRunName('current'),
          difference: text,
        })
      : text,
  )
  return ` (${texts.join(', ')})`
}

const getLevelName = ({ value, names }: ComparedLevel) =>
  [toShownValue(value), names.join(' / ')]
    .filter((part) => part !== '')
    .join(' ')

const toList = (levels: ComparedLevel[]) =>
  new Intl.ListFormat(locale.value).format(levels.map(getLevelName))

function getPassageText(passage: RunPassage): string {
  if (passage.type === 'from' || passage.type === 'later')
    return t(`previousRun.passage.${passage.type}`, {
      time: format(passage.time),
    })
  // Not of two runs, which both have a value at the start of their time
  if (passage.type === 'fromFirst') return getCellText(passage, false)
  const key = passage.type === 'fromStart' ? 'fromStart' : 'never'
  return t(`previousRun.passage.${key}`)
}

function getLevelText(comparison: LevelComparison): string {
  const { levels, current, previous, difference } = comparison
  const types = [current.type, previous.type]
  const names = toList(levels)
  if (types.every((type) => type === 'below'))
    return t('previousRun.bothBelow', { levels: names })
  if (types.every((type) => type === 'below' || type === 'notAbove'))
    return t('previousRun.neitherAbove', { levels: names })
  return (
    t('previousRun.level', {
      level: names,
      thisRun: getRunName('current'),
      otherRun: getRunName('previous'),
      current: getPassageText(current),
      previous: getPassageText(previous),
    }) + inBrackets(getTimeTexts(difference))
  )
}

const levelTexts = computed(
  () => ready.value?.comparison.levels.map(getLevelText) ?? [],
)

const maximumText = computed(() => {
  if (!ready.value) return ''
  const { current, previous, difference } = ready.value.comparison
  const getText = ({ max, maxTime }: RunMaximum) =>
    t('previousRun.valueOn', { value: withUnit(max), time: format(maxTime) })
  const text = t('previousRun.highest', {
    thisRun: getRunName('current'),
    otherRun: getRunName('previous'),
    current: getText(current),
    previous: getText(previous),
  })
  if (!difference) return text
  const { value, time } = difference
  return text + inBrackets([getValueText(value), ...getTimeTexts(time)])
})

const ENDS = { rising: 'endsRising', flat: 'endsFlat' } as const

/** What one of the runs does at or after the end of the shared time */
function getRemarks(
  { isRising, flatUntil, endsAt, later, maxTime }: RunMaximum,
  run: string,
): string[] {
  const values = { run }
  const texts: string[] = []
  if (isRising) {
    const isFlat = flatUntil !== undefined
    const atEnd = isFlat ? 'flat' : 'rising'
    const key = endsAt === undefined ? atEnd : ENDS[atEnd]
    const time = format(flatUntil ?? maxTime)
    texts.push(t(`previousRun.${key}`, { ...values, time }))
  } else if (endsAt !== undefined) {
    texts.push(t('previousRun.ends', { ...values, time: format(endsAt) }))
  }
  if (later) {
    const value = withUnit(later.max)
    const time = format(later.maxTime)
    texts.push(t('previousRun.higherAfter', { ...values, value, time }))
  }
  return texts
}
const remarks = computed(() => {
  if (several.value) return getSeveralRemarks(several.value)
  const comparison = ready.value?.comparison
  if (!comparison) return []
  return [
    ...getRemarks(comparison.current, getRunName('current')),
    ...getRemarks(comparison.previous, getRunName('previous')),
  ]
})

const caveats = computed(() => {
  const { value: other } = several
  const comparison = ready.value?.comparison ?? other?.comparison
  if (!comparison) return []
  const { imprecision } = comparison
  const withGaps =
    'levels' in comparison && other
      ? other.runs
          .filter((_, index) => other.comparison.runs[index].maximum?.hasGaps)
          .map(({ name }) => name)
      : (['current', 'previous'] as const)
          .filter((name) => ready.value?.comparison[name].hasGaps)
          .map(getRunName)
  return [
    ...withGaps.map((run) => t('previousRun.gaps', { run })),
    ...(imprecision
      ? [
          t('charts.passages.imprecise', {
            duration: formatHours(imprecision, n),
          }),
        ]
      : []),
    ...(props.hasEnsembles ? [t('previousRun.noEnsembles')] : []),
  ]
})

/** What the table has no column for */
function getSeveralRemarks(state: SeveralRunsState): string[] {
  const { runs, comparison, hasOtherModels } = state
  const { lowLevels, isBelowLowLevels } = comparison
  const ends = comparison.runs
    .filter(({ type }) => type === 'compared')
    .map(({ maximum }) => maximum?.endsAt)
  // When all end at one time, that is the end in the caption
  const isOneEnd = new Set(ends).size === 1 && ends[0] === comparison.end
  return [
    ...(lowLevels.length > 0
      ? [
          t(`runComparison.${isBelowLowLevels ? 'below' : 'notAbove'}`, {
            levels: toList(lowLevels),
          }),
        ]
      : []),
    ...comparison.runs.flatMap(({ type, maximum }, index) =>
      type === 'compared' && maximum
        ? getRemarks(
            { ...maximum, endsAt: isOneEnd ? undefined : maximum.endsAt },
            runs[index].name,
          )
        : [],
    ),
    ...(hasOtherModels ? [t('runComparison.otherModels')] : []),
  ]
}

function getCellText(passage: RunPassage, isRising: boolean): string {
  if ('time' in passage)
    return t(`runComparison.${passage.type}`, { time: format(passage.time) })
  if (passage.type === 'fromStart') return t('runComparison.fromStart')
  // How high a rising run gets is not known
  return t(`runComparison.${isRising ? 'notYet' : 'never'}`)
}

const NOTHING = '–'

function getDifferenceText(difference: ComparedRun['difference']): string {
  if (!difference) return NOTHING
  const { value, time } = difference
  return [getValueText(value), ...getTimeTexts(time)]
    .map(({ text }) => text)
    .join(', ')
}

/** Why nothing is known of a run */
const UNKNOWN = {
  loaded: 'noForecast',
  loading: 'loading',
  failed: 'notLoaded',
} as const

const table = computed(() => {
  if (!several.value) return undefined
  const { runs, comparison } = several.value
  const { start, end, levels } = comparison
  const rows = runs.map(({ title, state }, index): RunComparisonRow => {
    const { type, maximum, difference, passages } = comparison.runs[index]
    if (type === 'noValues')
      return {
        name: title,
        cells: [NOTHING, NOTHING, t(`runComparison.${UNKNOWN[state]}`)],
        lastSpan: 1 + levels.length,
      }
    const { max, maxTime } = maximum!
    const highest = [withUnit(max), format(maxTime)]
    const isRising = type === 'rising'
    const rising = maximum!.flatUntil ? 'flat' : 'rising'
    return {
      name: title,
      cells: [
        ...highest,
        isRising ? t(`runComparison.${rising}`) : getDifferenceText(difference),
        ...levels.map((_, level) =>
          passages[level] ? getCellText(passages[level], isRising) : NOTHING,
        ),
      ],
    }
  })
  const compared = comparison.runs.filter(({ type }) => type === 'compared')
  const caption = compared.length > 1 ? 'caption' : 'nothingCompared'
  return {
    caption: t(`runComparison.${caption}`, {
      start: format(start),
      end: format(end),
    }),
    headings: [
      t('runComparison.run'),
      t('runComparison.highest'),
      t('runComparison.when'),
      t('runComparison.against', { run: runs[0].name }),
      ...levels.map((level) =>
        t('runComparison.above', { level: getLevelName(level) }),
      ),
    ],
    rows,
  }
})
</script>
