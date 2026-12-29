import { computed, type ComputedRef } from 'vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDashboardPanel } from '@/services/useDashboardPanel'

/**
 * Whether a display has the layout for a low window, see `isLow` of
 * `useBreakpoints`. Not in a dashboard, which keeps its grid and its panels.
 */
export function useLowLayout(): ComputedRef<boolean> {
  const { isLow } = useBreakpoints()
  const panel = useDashboardPanel()
  return computed(() => isLow.value && !panel)
}
