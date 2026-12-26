import { defineStore } from 'pinia'
import { effectScope, type EffectScope } from 'vue'
import { useTopologyThresholds } from '@/services/useTopologyThresholds'

type NodeRequest = ReturnType<typeof useTopologyThresholds>

/**
 * The thresholds of the nodes of maps that do not follow the overview, such as
 * those of a dashboard. The maps of one node share one request.
 */
export const useNodeThresholdsStore = defineStore('nodeThresholds', () => {
  const requests = new Map<
    string,
    { request: NodeRequest; scope: EffectScope; users: number }
  >()

  /** Each call needs a `release` when the map no longer uses it */
  function acquire(nodeId: string): NodeRequest {
    const known = requests.get(nodeId)
    if (known) {
      known.users += 1
      return known.request
    }
    // Not of the map that happens to be the first
    const scope = effectScope(true)
    const request = scope.run(() => useTopologyThresholds(() => ({ nodeId })))!
    requests.set(nodeId, { request, scope, users: 1 })
    return request
  }

  function release(nodeId: string): void {
    const known = requests.get(nodeId)
    if (!known) return
    known.users -= 1
    if (known.users > 0) return
    known.scope.stop()
    requests.delete(nodeId)
  }

  return { acquire, release }
})
