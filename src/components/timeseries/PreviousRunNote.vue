<template>
  <!-- It can scroll when there are many levels, so the keyboard has to get there -->
  <section
    ref="note"
    :tabindex="isScrollable ? 0 : undefined"
    :aria-label="t('previousRun.show')"
    :aria-busy="state.type === 'loading'"
    class="tw:max-h-2/5 tw:shrink-0 tw:overflow-y-auto tw:border-0 tw:border-t tw:border-solid tw:border-border tw:bg-surface tw:px-2 tw:py-1 tw:text-(length:--ui-font-size) tw:leading-snug tw:text-on-surface"
    data-testid="previous-run-note"
  >
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2">
      <span class="tw:font-medium">{{ heading }}</span>
      <UiSelect
        v-if="choices.length > 1"
        v-model="choice"
        :items="choices"
        :aria-label="t('previousRun.series')"
        density="compact"
        class="tw:w-64 tw:max-w-full"
      />
      <output v-if="message">{{ message }}</output>
      <UiButton
        v-if="state.type === 'failed'"
        variant="text"
        size="sm"
        @click="emit('retry')"
        >{{ t('charts.tryAgain') }}</UiButton
      >
      <span v-if="ready" class="tw:text-muted">{{
        t('previousRun.range', {
          start: format(ready.comparison.start),
          end: format(ready.comparison.end),
        })
      }}</span>
    </div>
    <ul
      v-if="ready"
      class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-x-6 tw:p-0"
    >
      <li v-for="level in ready.comparison.levels" :key="level.levels[0].value">
        {{ getLevelText(level) }}
      </li>
      <li>{{ maximumText }}</li>
    </ul>
    <p v-if="remarks.length > 0" class="tw:m-0">{{ remarks.join(' ') }}</p>
    <p v-if="caveats.length > 0" class="tw:m-0 tw:text-muted">
      {{ caveats.join(' ') }}
    </p>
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

const props = defineProps<{
  state: PreviousRunState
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
  const { scrollHeight = 0, clientHeight = 0 } = note.value ?? {}
  isScrollable.value = scrollHeight > clientHeight
}
useResizeObserver(note, updateScrollable)
// At its largest height another text does not resize it
watch(
  () => [props.state, props.choices],
  () => nextTick(updateScrollable),
)

const ready = computed(() =>
  props.state.type === 'ready' ? props.state : undefined,
)
const heading = computed(() => {
  const { t0 } = props.state
  if (!t0) return t('previousRun.show')
  return t(`previousRun.${ready.value ? 'heading' : 'name'}`, { t0 })
})
const message = computed(() =>
  ready.value ? undefined : t(`previousRun.state.${props.state.type}`),
)

const withUnit = (value: number) =>
  [toShownValue(value), ready.value?.unit].filter(Boolean).join(' ')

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

function getTimeText(difference: number | undefined): string[] {
  if (difference === undefined) return []
  if (Math.abs(difference) < MINUTE) return [t('previousRun.sameTime')]
  const key = difference < 0 ? 'earlier' : 'later'
  return [t(`previousRun.${key}`, { duration: formatDuration(difference) })]
}

const inBrackets = (texts: string[]) =>
  texts.length > 0 ? ` (${texts.join(', ')})` : ''

const getLevelName = ({ value, names }: ComparedLevel) =>
  [toShownValue(value), names.join(' / ')]
    .filter((part) => part !== '')
    .join(' ')

function getPassageText(passage: RunPassage): string {
  if (passage.type === 'from')
    return t('previousRun.passage.from', { time: format(passage.time) })
  const key = passage.type === 'fromStart' ? 'fromStart' : 'never'
  return t(`previousRun.passage.${key}`)
}

function getLevelText(comparison: LevelComparison): string {
  const { levels, current, previous, difference } = comparison
  const types = [current.type, previous.type]
  const names = new Intl.ListFormat(locale.value).format(
    levels.map(getLevelName),
  )
  if (types.every((type) => type === 'below'))
    return t('previousRun.bothBelow', { levels: names })
  if (types.every((type) => type === 'below' || type === 'notAbove'))
    return t('previousRun.neitherAbove', { levels: names })
  return (
    t('previousRun.level', {
      level: names,
      current: getPassageText(current),
      previous: getPassageText(previous),
    }) + inBrackets(getTimeText(difference))
  )
}

const maximumText = computed(() => {
  const { current, previous, difference } = ready.value!.comparison
  const getText = ({ max, maxTime }: RunMaximum) =>
    t('previousRun.valueOn', { value: withUnit(max), time: format(maxTime) })
  const text = t('previousRun.highest', {
    current: getText(current),
    previous: getText(previous),
  })
  if (!difference) return text
  const { value, time } = difference
  const key = value > 0 ? 'higher' : 'lower'
  const valueText =
    value === 0
      ? t('previousRun.sameValue')
      : t(`previousRun.${key}`, { value: withUnit(Math.abs(value)) })
  return text + inBrackets([valueText, ...getTimeText(time)])
})

/** What one of the runs does at or after the end of the shared time */
function getRemarks(run: RunMaximum, name: 'current' | 'previous'): string[] {
  const { isRising, endsAt, later, maxTime } = run
  const values = { run: t(`previousRun.run.${name}`) }
  const texts: string[] = []
  if (isRising) {
    const key = endsAt === undefined ? 'rising' : 'endsRising'
    texts.push(t(`previousRun.${key}`, { ...values, time: format(maxTime) }))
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
  const comparison = ready.value?.comparison
  if (!comparison) return []
  return [
    ...getRemarks(comparison.current, 'current'),
    ...getRemarks(comparison.previous, 'previous'),
  ]
})

const caveats = computed(() => {
  const comparison = ready.value?.comparison
  if (!comparison) return []
  const { imprecision } = comparison
  const withGaps = (['current', 'previous'] as const).filter(
    (name) => comparison[name].hasGaps,
  )
  return [
    ...withGaps.map((name) =>
      t('previousRun.gaps', { run: t(`previousRun.run.${name}`) }),
    ),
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
</script>
