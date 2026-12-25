import type { WebOCDashboard } from '@deltares/fews-pi-requests'
import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'

interface MountedMapEntry {
  id: symbol
  getNodeId: () => string | undefined
}

interface DashboardMapContext {
  mapNodeId: ComputedRef<string | undefined>
  register: (getNodeId: () => string | undefined) => void
}

const DASHBOARD_MAP_KEY: InjectionKey<DashboardMapContext> =
  Symbol('dashboardMap')

function findConfiguredMapNodeId(
  dashboard: WebOCDashboard | undefined,
): string | undefined {
  for (const group of dashboard?.groups ?? []) {
    for (const element of group.elements ?? []) {
      const firstItem = element.items?.[0]
      if (firstItem?.component === 'map' && firstItem.topologyNodeId) {
        return firstItem.topologyNodeId
      }
    }
  }
  return undefined
}

export function provideDashboardMap(
  dashboard?: MaybeRefOrGetter<WebOCDashboard | undefined>,
): void {
  const entries = ref<MountedMapEntry[]>([])
  const hasMounted = ref(false)

  function register(getNodeId: () => string | undefined) {
    const id = Symbol('dashboardMapPanel')
    hasMounted.value = true
    entries.value = [...entries.value, { id, getNodeId }]
    onScopeDispose(() => {
      entries.value = entries.value.filter((entry) => entry.id !== id)
    })
  }

  const mapNodeId = computed(() => {
    for (const entry of entries.value) {
      const nodeId = entry.getNodeId()
      if (nodeId) return nodeId
    }
    if (hasMounted.value) return undefined
    return findConfiguredMapNodeId(toValue(dashboard))
  })

  provide(DASHBOARD_MAP_KEY, { mapNodeId, register })
}

export function useRegisterDashboardMap(
  nodeId: MaybeRefOrGetter<string | undefined>,
): void {
  const context = inject(DASHBOARD_MAP_KEY, null)
  context?.register(() => toValue(nodeId))
}

export function useDashboardMapNodeId(): ComputedRef<string | undefined> {
  const context = inject(DASHBOARD_MAP_KEY, null)
  return computed(() => context?.mapNodeId.value)
}
