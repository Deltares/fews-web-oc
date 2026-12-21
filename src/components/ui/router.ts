/**
 * The router of the app, if it has one. Read from the app instead of
 * imported from vue-router, so the components also work in an app without a
 * router, and in a micro frontend use the router of the host.
 */
import { getCurrentInstance, type Component } from 'vue'

/** A location of vue-router: a path, or an object with a path or a name */
export type UiRouteLocation =
  | string
  | {
      path?: string
      name?: string | symbol
      params?: Record<string, any>
      query?: Record<string, any>
      hash?: string
      replace?: boolean
      force?: boolean
      state?: Record<string, any>
    }

export interface UiRouter {
  resolve: (to: any) => { href: string }
  push: (to: any) => Promise<unknown>
}

/** Call in setup */
export function useUiRouter(): UiRouter | undefined {
  return getCurrentInstance()?.appContext.config.globalProperties.$router
}

/** The RouterLink component that the router registered; call in setup */
export function useRouterLink(): Component | undefined {
  return getCurrentInstance()?.appContext.components.RouterLink
}
