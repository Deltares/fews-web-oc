import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import { computed, ref } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { LegendItem } from './legend'
import { getLevelGroups, type LevelGroups } from './thresholdGroups'
import {
  getThresholdLegendItems,
  getThresholdLevels,
  type LegendLevel,
} from './thresholds'

export interface ThresholdsOptions {
  config: () => ChartConfig
  series: () => Record<string, Series>
  /** The keys of the requests without an answer yet */
  pendingKeys: () => string[]
  /** Not in e.g. a vertical profile */
  enabled: () => boolean
}

/** Hidden as a whole, or only as part of the groups with these ids */
type HiddenState = true | string[]

/**
 * The thresholds of a chart, and which of them the user hid. That is kept here
 * and not in the plot, so it survives new data, another period and a new plot.
 */
export function useThresholds(options: ThresholdsOptions) {
  const levels = computed(() =>
    options.enabled()
      ? getThresholdLevels(options.config(), options.series())
      : [],
  )
  const levelsKey = computed(() => levels.value.map(({ id }) => id).join())

  // The headers of the series have the groups. They wait for all of these, so
  // the legend changes once at most, and not at all while others are loading.
  const isLoading = computed(() => {
    const pending = new Set(options.pendingKeys())
    const loaded = new Set(
      Object.entries(options.series()).map(
        ([key, { ensemble }]) => ensemble?.requestKey ?? key,
      ),
    )
    return levels.value
      .flatMap(({ sources }) => sources)
      .flatMap(({ item }) => item.dataResources)
      .some((key) => pending.has(key) && !loaded.has(key))
  })
  const grouping = computed<{ key: string; groups: LevelGroups }>(
    (previous) => {
      const key = levelsKey.value
      if (!isLoading.value) {
        return { key, groups: getLevelGroups(levels.value, options.series()) }
      }
      return previous?.key === key ? previous : { key, groups: new Map() }
    },
  )
  const getGroupIds = (lineId: string) =>
    (grouping.value.groups.get(lineId) ?? []).map(({ id }) => id)

  // Those of another display are shown again
  const hidden = ref<{ key: string; lines: Record<string, HiddenState> }>()
  const hiddenLines = computed(() =>
    hidden.value?.key === levelsKey.value ? hidden.value.lines : {},
  )

  /** A line without a group given: it is drawn if one of its groups is shown */
  function isHidden(lineId: string, groupId?: string): boolean {
    const state = hiddenLines.value[lineId] ?? []
    if (state === true) return true
    if (groupId !== undefined) return state.includes(groupId)
    const groupIds = getGroupIds(lineId)
    return groupIds.length > 0 && groupIds.every((id) => state.includes(id))
  }

  const hiddenIds = computed<ReadonlySet<string>>(
    () =>
      new Set(
        levels.value.map(({ id }) => id).filter((lineId) => isHidden(lineId)),
      ),
  )

  function getNextState(
    lineId: string,
    groupId: string | undefined,
    hide: boolean,
  ): HiddenState {
    const groupIds = getGroupIds(lineId)
    if (groupId === undefined || !groupIds.includes(groupId)) return hide || []
    const next = groupIds.filter((id) =>
      id === groupId ? hide : isHidden(lineId, id),
    )
    // As a whole, so it stays hidden when its groups change
    return next.length === groupIds.length || next
  }

  function setHidden(changed: LegendLevel[], hide: boolean) {
    const lines = { ...hiddenLines.value }
    for (const { lineIds, groupId } of changed) {
      for (const id of lineIds) lines[id] = getNextState(id, groupId, hide)
    }
    hidden.value = { key: levelsKey.value, lines }
  }

  function hideAll() {
    hidden.value = {
      key: levelsKey.value,
      lines: Object.fromEntries(levels.value.map(({ id }) => [id, true])),
    }
  }

  /** What is hidden now, to go back to it with `restoreHidden` */
  const getHidden = () => hidden.value

  function restoreHidden(earlier: ReturnType<typeof getHidden>) {
    hidden.value = earlier
  }

  const getLegendItems = (entries: readonly LegendEntry[], name: string) =>
    getThresholdLegendItems(entries, levels.value, {
      groups: grouping.value.groups,
      isHidden,
      name,
    })

  return {
    levels,
    hiddenIds,
    setHidden,
    hideAll,
    getHidden,
    restoreHidden,
    getLegendItems,
  }
}

/** The levels of an entry of the legend, or the one of a row in its list */
export function findLegendLevels(
  items: LegendItem[],
  id: string,
): LegendLevel[] | undefined {
  for (const { id: itemId, levels } of items) {
    if (!levels) continue
    if (itemId === id) return levels
    const level = levels.find((candidate) => candidate.id === id)
    if (level) return [level]
  }
  return undefined
}
