import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LocationQuery } from 'vue-router'
import { timeFromQuery } from '@/lib/dashboard/fullDisplay'
import { toShortHumanReadableDate } from '@/lib/date'
import { MAX_RUNS, runsToQuery } from '@/lib/runs/runsQuery'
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
  /** Also the other runs that are shown, such as the current one of now */
  | 'hold'

interface HeldRun {
  taskRunId: string
  name: string
}

/** Of each map its run, undefined when it is not clear which one that is */
type RunsOfMaps = (HeldRun | undefined)[]

/**
 * The choice of the runs of a link to this page. What it says in words is made
 * from the query of the link, so the two cannot differ.
 *
 * @param pageQuery the query of the page, which a link has too
 */
export function useRunsOfLink(pageQuery: () => LocationQuery) {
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
    () => hasPicks.value || mapRuns.hasMap || shownRuns.runs.length > 0,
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

  /** What the maps show now, undefined when that is not asked or loading */
  const asked = computed(() => {
    if (choice.value !== 'hold') return undefined
    const pictures = mapRuns.maps.map((map) => {
      const id = map.getTaskRunId()
      if (id || !map.getPicture) return { key: id ?? '', renewal: 0 }
      return map.getPicture()
    })
    if (pictures.includes(undefined)) return undefined
    return {
      key: JSON.stringify(pictures.map((picture) => picture?.key)),
      renewals: JSON.stringify(pictures.map((picture) => picture?.renewal)),
    }
  })
  const askedText = computed(() => JSON.stringify(asked.value))

  const answer = shallowRef<{ key: string; asked: string; runs: RunsOfMaps }>()
  /** Of other maps than those of now it says nothing, also when it is late */
  const runsOfMaps = computed(() =>
    answer.value && answer.value.key === asked.value?.key
      ? answer.value.runs
      : undefined,
  )
  /** Until there is an answer, so also during a next try */
  const hasFailed = ref(false)
  const failedFor = ref<string>()
  /** Also when the picture is renewed: it can be of another run since */
  const isLoading = computed(
    () =>
      choice.value === 'hold' &&
      (!asked.value ||
        ![answer.value?.asked, failedFor.value].includes(askedText.value)),
  )

  async function findRunOfMap(map: MapOfRuns): Promise<HeldRun | undefined> {
    const id = map.getTaskRunId()
    const run = id ? taskRuns.getTaskRunById(id) : await map.fetchCurrentRun?.()
    return run && { taskRunId: run.taskRunId, name: getRunName(run) }
  }

  let lastRequest = 0
  async function findRunsOfMaps() {
    const request = ++lastRequest
    failedFor.value = undefined
    if (!asked.value) {
      // No old answer when the choice is made again
      if (choice.value !== 'hold') answer.value = undefined
      return
    }
    const { key } = asked.value
    const text = askedText.value
    try {
      const runs = await Promise.all(mapRuns.maps.map(findRunOfMap))
      if (request !== lastRequest) return
      answer.value = { key, asked: text, runs }
      hasFailed.value = false
    } catch (error) {
      if (request !== lastRequest) return
      console.error('The runs for the link could not be loaded', error)
      answer.value = undefined
      failedFor.value = text
      hasFailed.value = true
    }
  }

  // Only as long as the choice is made: that is when the request has a use
  watch(askedText, findRunsOfMaps, { immediate: true })

  /** With and without an id: only the first can be in a link */
  const runsOfCharts = computed(() =>
    shownRuns.runs.map(({ taskRunId, name, t0 }) => ({
      taskRunId,
      name: `${name}, T0 ${toShortHumanReadableDate(t0)}`,
    })),
  )
  const held = computed<HeldRun[]>(() => {
    if (choice.value !== 'hold') return []
    const runs = [...runsOfCharts.value, ...(runsOfMaps.value ?? [])]
    return runs.flatMap((run) =>
      run?.taskRunId ? { taskRunId: run.taskRunId, name: run.name } : [],
    )
  })
  /** All that the choice asks for */
  const wantedIds = computed(() => {
    const heldIds = new Set(held.value.map(({ taskRunId }) => taskRunId))
    return [...picks.value.filter((id) => !heldIds.has(id)), ...heldIds]
  })

  /** What the words are made from. Undefined when that is not known */
  const saidQuery = computed(() => {
    if (choice.value === 'follow') return runsToQuery([], undefined)
    if (choice.value === 'picks') {
      return runsToQuery(picks.value, taskRuns.mapRunId)
    }
    if (!runsOfMaps.value || held.value.length === 0) return undefined
    const mapRunId = runsOfMaps.value.find(Boolean)?.taskRunId
    // When not all fit: the map first, then what is shown, then the picks
    const byWeight = new Set([
      ...(mapRunId ? [mapRunId] : []),
      ...held.value.map(({ taskRunId }) => taskRunId),
      ...wantedIds.value,
    ])
    const kept = new Set([...byWeight].slice(0, MAX_RUNS))
    const ids = wantedIds.value.filter((id) => kept.has(id))
    return runsToQuery(ids, mapRunId)
  })

  /**
   * Undefined as long as there is nothing to copy. While the picture is renewed
   * the words stay, so they are not read out each minute
   */
  const query = computed(() => (isLoading.value ? undefined : saidQuery.value))

  function getNameById(id: string): string {
    const run = taskRuns.getTaskRunById(id)
    return run
      ? getRunName(run)
      : (held.value.find(({ taskRunId }) => taskRunId === id)?.name ?? id)
  }

  /** What is on the page and not in the link */
  function describeOmissions(ids: string[]): string[] {
    const isHold = choice.value === 'hold'
    const ofMaps = isHold
      ? (runsOfMaps.value ?? []).map((run) => run?.taskRunId)
      : mapRuns.maps.map((map) => map.getTaskRunId())
    const count = wantedIds.value.filter((id) => !ids.includes(id)).length
    const texts = [
      new Set(ofMaps).size > 1 && t('share.runs.mapsDiffer'),
      count > 0 && t('share.runs.tooMany', { count }, count),
    ]
    if (isHold) {
      const names = runsOfCharts.value
        .filter(({ taskRunId }) => !taskRunId)
        .map(({ name }) => name)
      const runs = [...new Set(names)].join('; ')
      texts.push(
        ofMaps.includes(undefined) && t('share.runs.mapUnknown'),
        runs !== '' && t('share.runs.notHeld', { runs }),
      )
    }
    texts.push(
      mapRuns.maps.some((map) => map.isKeptShown?.()) &&
        t('share.runs.withoutKept'),
    )
    return texts.filter((text) => text !== false)
  }

  function describeTime(): string[] {
    const time = timeFromQuery(pageQuery())
    if (time) {
      const text = toShortHumanReadableDate(time)
      return [t('share.runs.holdsTime', { time: text })]
    }
    return choice.value === 'hold' ? [t('share.runs.withoutTime')] : []
  }

  const texts = computed(() => {
    if (!saidQuery.value) {
      if (isLoading.value) return [t('common.loading')]
      return [t(hasFailed.value ? 'share.runs.failed' : 'share.runs.unknown')]
    }
    const { runs, mapRun } = saidQuery.value
    const ids = runs?.split(',') ?? []
    const others = ids.filter((id) => id !== mapRun)
    const also =
      others.length === 1
        ? t('share.runs.alsoHolds', { run: getNameById(others[0]) })
        : t('share.runs.alsoHoldsRuns', { count: others.length })
    return [
      mapRun
        ? t('share.runs.mapHolds', { run: getNameById(mapRun) })
        : t('share.runs.follows'),
      ...(others.length > 0 ? [also] : []),
      ...(choice.value === 'follow' ? [] : describeOmissions(ids)),
      ...describeTime(),
    ]
  })

  return {
    hasRuns,
    choice,
    choices,
    texts,
    query,
    hasFailed: computed(() => choice.value === 'hold' && hasFailed.value),
    isLoading,
    retry: findRunsOfMaps,
  }
}
