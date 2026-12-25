import {
  type RouteLocationNamedRaw,
  type Router,
  useRoute,
  useRouter,
} from 'vue-router'
import {
  type FullDisplayRequest,
  fullDisplayRoute,
  TIME_QUERY,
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
    // was left: its own history entry gets that time. Not before the user
    // has left: a question about unsaved work can keep the user here, and
    // the URL has to be as it was then.
    const query = withTime(route.query, request.time)
    if (query[TIME_QUERY] !== route.query[TIME_QUERY]) {
      if (!(await leavingGoesThrough(router, to))) return
      await router.replace({ query, hash: route.hash })
    }
    await router.push(to)
  }
}

/**
 * Whether a navigation to `to` passes the leave guards of the current
 * display, such as the question about unsaved work. Asks that question, and
 * stops before the route changes: the navigation itself is still to be made.
 * A display forgets its unsaved work when the user chooses to leave, so the
 * navigation that follows does not ask again.
 */
async function leavingGoesThrough(
  router: Router,
  to: RouteLocationNamedRaw,
): Promise<boolean> {
  const target = router.resolve(to).fullPath
  let passed = false
  // After the guards of the components, before the route is changed
  const stop = router.beforeResolve((next) => {
    if (next.fullPath !== target) return
    passed = true
    return false
  })
  try {
    await router.push(to)
  } finally {
    stop()
  }
  return passed
}
