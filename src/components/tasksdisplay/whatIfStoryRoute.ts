import { provide, reactive, toValue, type MaybeRefOrGetter } from 'vue'
import {
  routeLocationKey,
  type RouteLocationNormalizedLoaded,
} from 'vue-router'

/** The form reads which display and node are open from the route */
export function provideStoryRoute(name: MaybeRefOrGetter<string>): void {
  const route = {
    get name() {
      return toValue(name)
    },
    params: { nodeId: ['node'] },
    query: {},
  }
  provide(
    routeLocationKey,
    reactive(route) as unknown as RouteLocationNormalizedLoaded,
  )
}
