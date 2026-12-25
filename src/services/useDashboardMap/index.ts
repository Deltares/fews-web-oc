import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowReactive,
  toValue,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'

type NodeId = MaybeRefOrGetter<string | undefined>

const DASHBOARD_MAPS_KEY: InjectionKey<Set<{ nodeId: NodeId }>> =
  Symbol('dashboardMaps')

/** Lets the panels of a dashboard find the map that is shown in it. */
export function provideDashboardMap() {
  provide(DASHBOARD_MAPS_KEY, shallowReactive(new Set()))
}

/** Says which node the map shows, as long as the map is in the dashboard. */
export function useRegisterDashboardMap(nodeId: NodeId) {
  const maps = inject(DASHBOARD_MAPS_KEY, undefined)
  if (!maps) return
  const map = { nodeId }
  maps.add(map)
  onScopeDispose(() => maps.delete(map))
}

/** The node of the first map in the dashboard; undefined without a map. */
export function useDashboardMapNodeId() {
  const maps = inject(DASHBOARD_MAPS_KEY, undefined)
  return computed(() =>
    [...(maps ?? [])].map(({ nodeId }) => toValue(nodeId)).find(Boolean),
  )
}
