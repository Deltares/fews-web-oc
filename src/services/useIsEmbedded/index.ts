import { computed, type ComputedRef } from 'vue'
import { useRoute } from 'vue-router'

/** Whether another page shows this one, without the bars of the WebOC */
export function useIsEmbedded(): ComputedRef<boolean> {
  const route = useRoute()
  return computed(
    () =>
      // The address is already there before the first route is
      route.path.startsWith('/embed/') ||
      globalThis.location.href.includes('/embed/'),
  )
}
