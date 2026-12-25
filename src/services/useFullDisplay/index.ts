import { useRoute, useRouter } from 'vue-router'
import {
  type FullDisplayRequest,
  fullDisplayRoute,
  withTime,
} from '@/lib/dashboard/fullDisplay'
import { useTopologyNodesStore } from '@/stores/topologyNodes'

/**
 * Opens a panel of the dashboard of the current route in the full display of
 * its node. The full display gets the time of the dashboard and the way back
 * to it in the URL query, so both survive a reload.
 */
export function useOpenFullDisplay() {
  const router = useRouter()
  const route = useRoute()
  const topologyNodesStore = useTopologyNodesStore()

  return async function openFullDisplay(
    request: FullDisplayRequest,
  ): Promise<void> {
    const dashboardNodeId = [route.params.nodeId]
      .flat()
      .filter((id): id is string => !!id)
    // Two node ids: the leaves of the topology are shown as buttons, and a
    // leaf is addressed together with its parent
    const parentNodeId =
      dashboardNodeId.length > 1
        ? topologyNodesStore.getParentNodeById(request.panel.node.id)?.id
        : undefined
    const topologyId = [route.params.topologyId].flat()[0] || undefined
    const to = fullDisplayRoute({
      panel: request.panel,
      topologyId,
      parentNodeId,
      dashboardNodeId,
      time: request.time,
    })
    if (!to?.name || !router.hasRoute(to.name)) return

    // The back button of the browser returns to the dashboard at the time it
    // was left
    await router.replace({
      query: withTime(route.query, request.time),
      hash: route.hash,
    })
    await router.push(to)
  }
}
