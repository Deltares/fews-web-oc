import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowReactive,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'
import type { WebOCDashboard } from '@deltares/fews-pi-requests'

type NodeId = MaybeRefOrGetter<string | undefined>

interface DashboardMaps {
  register: (nodeId: NodeId) => void
  nodeIds: ComputedRef<string[]>
}

const DASHBOARD_MAPS_KEY: InjectionKey<DashboardMaps> = Symbol('dashboardMaps')

/** Lets the panels of a dashboard find the maps that are shown in it. */
export function provideDashboardMap(
  dashboard: MaybeRefOrGetter<WebOCDashboard>,
) {
  const maps = shallowReactive(new Set<{ nodeId: NodeId }>())

  // Maps are shown and replaced at any moment, the panels keep their order
  const panels = computed(() =>
    (toValue(dashboard).groups ?? []).flatMap(({ elements }) =>
      (elements ?? []).map(({ items }) =>
        (items ?? []).map((item) => item.topologyNodeId),
      ),
    ),
  )
  const panelIndex = (nodeId: string) => {
    const index = panels.value.findIndex((ids) => ids.includes(nodeId))
    return index < 0 ? Infinity : index
  }

  provide(DASHBOARD_MAPS_KEY, {
    register: (nodeId) => {
      const map = { nodeId }
      maps.add(map)
      onScopeDispose(() => maps.delete(map))
    },
    nodeIds: computed(() => {
      const ids = [...maps].flatMap(({ nodeId }) => toValue(nodeId) ?? [])
      return [...new Set(ids)].sort((first, second) => {
        const [a, b] = [panelIndex(first), panelIndex(second)]
        return a === b ? 0 : a - b
      })
    }),
  })
}

/** Says which node the map shows, as long as the map is in the dashboard. */
export function useRegisterDashboardMap(nodeId: NodeId) {
  inject(DASHBOARD_MAPS_KEY, undefined)?.register(nodeId)
}

/** The nodes of the maps in the dashboard, in the order of its panels. */
export function useDashboardMapNodeIds() {
  const maps = inject(DASHBOARD_MAPS_KEY, undefined)
  return computed(() => maps?.nodeIds.value ?? [])
}
