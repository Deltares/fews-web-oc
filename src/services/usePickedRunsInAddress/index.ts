import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LocationQuery } from 'vue-router'
import {
  MAP_RUN_QUERY,
  MAX_RUNS,
  RUNS_QUERY,
  runsFromQuery,
  runsToQuery,
} from '@/lib/runs/runsQuery'
import { loadUnknownPicks } from '@/services/usePickedRuns'
import { useStateInAddress } from '@/services/useStateInAddress'
import { useAlertsStore } from '@/stores/alerts'
import { useMapRunsStore } from '@/stores/mapRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'

/**
 * Keeps the picked runs, and the one of them on the map, in the URL query for
 * the whole app, see `useStateInAddress`. They are kept nowhere else: a visit
 * without them in its address starts without picks.
 */
export function usePickedRunsInAddress() {
  const store = useTaskRunsStore()
  const alerts = useAlertsStore()
  const { t } = useI18n()

  const toQuery = () => runsToQuery(store.pickedIds, store.mapRunId)

  // At the tick that is one too many, not only after a reload
  watch(
    () =>
      store.pickedIds.length - (toQuery()[RUNS_QUERY]?.split(',').length ?? 0),
    (count, oldCount) => {
      if (count === 0 || oldCount > 0) return
      const message = t('workflow.picksNotInAddress', { max: MAX_RUNS })
      alerts.addAlert({ type: 'warning', message })
    },
  )

  function isOfApp(query: LocationQuery): boolean {
    const { ids, mapRunId } = runsFromQuery(query)
    const own = toQuery()
    const ownIds = new Set(own[RUNS_QUERY]?.split(','))
    return (
      mapRunId === own[MAP_RUN_QUERY] &&
      ids.length === ownIds.size &&
      ids.every((id) => ownIds.has(id))
    )
  }

  function takeOver(query: LocationQuery) {
    const { ids, mapRunId, isCut } = runsFromQuery(query)
    if (isCut) {
      alerts.addAlert({ type: 'warning', message: t('workflow.linkIsCut') })
    }
    // Nothing in it that can be a run
    if (ids.length === 0) return
    const colors = useTaskRunColorsStore()
    for (const id of store.pickedIds) {
      if (!ids.includes(id)) colors.releaseColor(id)
    }
    store.pickByIds(ids, mapRunId)
    for (const id of ids) colors.assignColor(id)
    useMapRunsStore().select(mapRunId)
    void loadUnknownPicks()
  }

  useStateInAddress({
    names: [RUNS_QUERY, MAP_RUN_QUERY],
    toQuery,
    isOfApp,
    takeOver,
  })
}
