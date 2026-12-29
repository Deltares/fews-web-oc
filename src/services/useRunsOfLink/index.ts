import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toShortHumanReadableDate } from '@/lib/date'
import { MAX_RUNS, RUNS_QUERY, runsToQuery } from '@/lib/runs/runsQuery'
import { useRunName } from '@/services/useRunName'
import { useMapRunsStore, type MapOfRuns } from '@/stores/mapRuns'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** What a link does with the runs */
export type LinkRuns =
  /** No picks: who opens it sees the run that is current by then */
  | 'follow'
  /** The picks, beside the run that is current by then */
  | 'picks'
  /** Also the run that is the current one now */
  | 'hold'

interface HeldRun {
  taskRunId: string
  name: string
}

interface Held {
  /** Without the picks, apart from one on a map */
  runs: HeldRun[]
  mapRunId?: string
  /** One link has one run for all maps */
  areMapsDifferent: boolean
  /** It is not clear which run a map shows */
  isMapUnknown: boolean
}

const uniqueById = (runs: HeldRun[]) => [
  ...new Map(runs.map((run) => [run.taskRunId, run])).values(),
]

/** The choice of the runs of a link to this page, and what it says in words */
export function useRunsOfLink() {
  const { t } = useI18n()
  const { getRunName } = useRunName()
  const taskRuns = useTaskRunsStore()
  const shownRuns = useShownRunsStore()
  const mapRuns = useMapRunsStore()

  // A run that is gone says nothing to who opens the link
  const picks = computed(() =>
    taskRuns.pickedIds.filter(
      (id) => taskRuns.getUnknownPick(id)?.state !== 'gone',
    ),
  )
  const hasPicks = computed(() => picks.value.length > 0)
  /** On other pages a link has nothing to do with runs */
  const hasRuns = computed(
    () => hasPicks.value || mapRuns.hasMap || shownRuns.currentRuns.length > 0,
  )

  const chosen = ref<LinkRuns | null>(null)
  const choice = computed<LinkRuns | null>({
    get: () => {
      const byDefault = hasPicks.value ? 'picks' : 'follow'
      const isThere = chosen.value !== 'picks' || hasPicks.value
      return (isThere && chosen.value) || byDefault
    },
    set: (value) => (chosen.value = value),
  })
  const choices = computed(() =>
    (['follow', 'picks', 'hold'] as const)
      .filter((value) => value !== 'picks' || hasPicks.value)
      .map((value) => ({ value, label: t(`share.runs.${value}`) })),
  )

  const held = shallowRef<Held | 'loading' | 'failed'>('loading')

  async function findRunOfMap(map: MapOfRuns): Promise<HeldRun | undefined> {
    const id = map.getTaskRunId()
    const run = id ? taskRuns.getTaskRunById(id) : await map.fetchCurrentRun?.()
    return run && { taskRunId: run.taskRunId, name: getRunName(run) }
  }

  let lastRequest = 0
  async function findHeldRuns() {
    const request = ++lastRequest
    held.value = 'loading'
    try {
      const ofMaps = await Promise.all(mapRuns.maps.map(findRunOfMap))
      if (request !== lastRequest) return
      const ofCharts = shownRuns.currentRuns.map(({ taskRunId, name, t0 }) => ({
        taskRunId,
        name: `${name}, T0 ${toShortHumanReadableDate(t0)}`,
      }))
      const known = ofMaps.flatMap((run) => run ?? [])
      held.value = {
        runs: uniqueById([...ofCharts, ...known]),
        mapRunId: known[0]?.taskRunId,
        areMapsDifferent: uniqueById(known).length > 1,
        isMapUnknown: known.length < ofMaps.length,
      }
    } catch (error) {
      if (request !== lastRequest) return
      console.error('The runs for the link could not be loaded', error)
      held.value = 'failed'
    }
  }

  // Again when the page shows another run: the link holds what is there now
  watch(
    () =>
      choice.value === 'hold' &&
      JSON.stringify([
        mapRuns.maps.map((map) => [map.getTaskRunId(), map.getTimeZero?.()]),
        shownRuns.currentRuns.map(({ taskRunId }) => taskRunId),
      ]),
    (shown) => {
      if (shown) void findHeldRuns()
    },
    { immediate: true },
  )

  /** Undefined as long as there is nothing to copy */
  const query = computed(() => {
    if (choice.value === 'follow') return runsToQuery([], undefined)
    if (choice.value === 'picks') {
      return runsToQuery(picks.value, taskRuns.mapRunId)
    }
    if (typeof held.value === 'string') return undefined
    const { runs, mapRunId } = held.value
    if (runs.length === 0) return undefined
    const ids = runs.map(({ taskRunId }) => taskRunId)
    const others = picks.value.filter((id) => !ids.includes(id))
    const room = Math.max(0, MAX_RUNS - ids.length)
    return runsToQuery([...others.slice(0, room), ...ids], mapRunId)
  })

  /** Of the runs in the link, those that are not named in the text */
  function countOthers(named: string[]): string[] {
    const ids = query.value?.[RUNS_QUERY]?.split(',') ?? []
    const count = ids.filter((id) => !named.includes(id)).length
    return count > 0 ? [t('share.runs.withPicks', { count }, count)] : []
  }

  function getHeldTexts(): string[] {
    if (held.value === 'loading') return [t('common.loading')]
    if (held.value === 'failed') return [t('share.runs.failed')]
    const { runs, areMapsDifferent, isMapUnknown } = held.value
    if (runs.length === 0) return [t('share.runs.unknown')]
    return [
      ...runs.map(({ name }) => t('share.runs.holds', { run: name })),
      ...countOthers(runs.map(({ taskRunId }) => taskRunId)),
      ...(areMapsDifferent ? [t('share.runs.mapsDiffer')] : []),
      ...(isMapUnknown && !areMapsDifferent
        ? [t('share.runs.mapFollows')]
        : []),
    ]
  }

  const texts = computed(() => {
    if (choice.value === 'hold') return getHeldTexts()
    const follows = t('share.runs.follows')
    if (choice.value === 'follow') return [follows]
    // Charts have the picks beside the current run, a map shows one run
    const onMap = mapRuns.hasMap
      ? taskRuns.getTaskRunById(taskRuns.mapRunId)
      : undefined
    return [
      onMap ? t('share.runs.holds', { run: getRunName(onMap) }) : follows,
      ...countOthers([]),
    ]
  })

  return {
    hasRuns,
    choice,
    choices,
    texts,
    query,
    hasFailed: computed(
      () => choice.value === 'hold' && held.value === 'failed',
    ),
    retry: findHeldRuns,
  }
}
