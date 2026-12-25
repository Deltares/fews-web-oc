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
  let stopCorrecting = () => {}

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
    const topologyId = [route.params.topologyId].flat().find(Boolean)
    const to = fullDisplayRoute({
      panel: request.panel,
      topologyId,
      parentNodeId,
      dashboardNodeId,
      time: request.time,
    })
    if (!to?.name || !router.hasRoute(to.name)) return

    // The back button of the browser returns to the dashboard at the time it
    // was left: the history entry that is left gets that time. One
    // navigation, and the entry is corrected at the moment the guards have
    // agreed: a question about unsaved work can keep the user here, and the
    // URL has to be as it was then.
    const start = route.fullPath
    const left = router.resolve({
      query: withTime(route.query, request.time),
      hash: route.hash,
    }).fullPath
    const target = router.resolve(to).fullPath
    // A request that was never answered, such as behind a question that
    // another navigation took over, leaves nothing behind
    stopCorrecting()
    let corrected = false
    const stop = router.beforeResolve((next, from) => {
      if (next.fullPath !== target || from.fullPath !== start) return
      if (left === start) return
      // The back or forward button of the browser can lead to the same
      // place while a question is open. The browser is at that entry
      // already then, and it is not the one to correct.
      if (router.options.history.location !== start) return
      router.options.history.replace(left)
      corrected = true
    })
    stopCorrecting = stop
    let failure: unknown
    try {
      failure = await router.push(to)
    } finally {
      stop()
    }
    // Stopped after the guards had agreed: the user is still here, with the
    // URL as it was
    if (failure && corrected && route.fullPath === start) {
      router.options.history.replace(start)
    }
  }
}
