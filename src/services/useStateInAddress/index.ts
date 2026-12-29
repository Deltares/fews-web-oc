import { onScopeDispose, watch } from 'vue'
import {
  isNavigationFailure,
  NavigationFailureType,
  useRouter,
  type LocationQuery,
  type RouteLocationNormalized,
} from 'vue-router'

/** Not on the pages to sign in, where the address is of someone else */
const hasState = (route: RouteLocationNormalized) =>
  route.matched.length > 0 && route.meta.layout !== 'EmptyLayout'

type QueryParts = Record<string, string | undefined>

interface Options {
  /**
   * The names in the query. Without the first one the address says nothing of
   * the state
   */
  names: readonly [string, ...string[]]
  /** The state as text, undefined for a part that is not in the address */
  toQuery: () => QueryParts
  /** Whether the query says what the app has already */
  isOfApp: (query: LocationQuery) => boolean
  takeOver: (query: LocationQuery) => void
}

/**
 * Keeps a state of the whole app in the URL query. Call it in the setup of the
 * app.
 *
 * - A state that arrives in the URL, by a link, a reload or the back button of
 *   the browser, becomes that of the app.
 * - A URL without it, such as the link of another node, changes nothing: the
 *   state of the app is written to it, in place of the entry of the history.
 */
export function useStateInAddress(options: Options) {
  const router = useRouter()
  const { names, isOfApp } = options

  const isSame = (query: LocationQuery | QueryParts, other?: QueryParts) =>
    names.every((name) => query[name] === other?.[name])

  // The navigation under way, which an update of the URL would cancel
  let pending: RouteLocationNormalized | undefined
  // The state on its way to the URL. One at a time, as each navigation cancels
  // the one before it.
  let writing: QueryParts | undefined
  // What was tried last: not again when the page does not keep it
  let tried: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  async function write() {
    const route = router.currentRoute.value
    if (pending || writing || !hasState(route)) return
    const next = options.toQuery()
    if (isSame(next, route.query as QueryParts) || isOfApp(route.query)) return
    const attempt = JSON.stringify([
      route.fullPath,
      ...names.map((name) => next[name]),
    ])
    if (attempt === tried) return
    tried = attempt
    writing = next
    const failure = await router
      .replace({
        path: route.path,
        query: { ...route.query, ...next },
        hash: route.hash,
      })
      .finally(() => (writing = undefined))
    if (isNavigationFailure(failure, NavigationFailureType.cancelled)) {
      tried = undefined
      writeSoon()
    } else if (isSame(router.currentRoute.value.query, next)) {
      // The same address can lose it again, by a link to the page itself
      tried = undefined
    }
  }

  // After the navigations that others start at the same moment
  function writeSoon() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      write().catch((error) => console.error(error))
    })
  }
  watch(() => JSON.stringify(options.toQuery()), writeSoon)

  const stops = [
    router.beforeEach((to) => {
      pending = to
    }),
    router.afterEach((to, from, failure) => {
      // A redirect back to where the user is ends with another target
      const isDuplicate = isNavigationFailure(
        failure,
        NavigationFailureType.duplicated,
      )
      if (to !== pending && !isDuplicate) return
      pending = undefined
      // Links within the app copy the query, also just after another choice
      const isCopy =
        isSame(to.query, from.query as QueryParts) ||
        (!!writing && isSame(to.query, writing))
      const isNew = !failure && to.query[names[0]] !== undefined && !isCopy
      if (isNew && hasState(to) && !isOfApp(to.query)) {
        options.takeOver(to.query)
      }
      writeSoon()
    }),
    router.onError(() => {
      pending = undefined
    }),
  ]
  onScopeDispose(() => {
    clearTimeout(timer)
    stops.forEach((stop) => stop())
  })
}
