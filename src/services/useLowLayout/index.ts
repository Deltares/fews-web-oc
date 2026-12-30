import { computed, type ComputedRef } from 'vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDashboardPanel } from '@/services/useDashboardPanel'

/**
 * Whether a display has the layout for a low window, see `isLow` of
 * `useBreakpoints`. In a dashboard only in one column, where a panel has the
 * width for it, also while it is enlarged: a grid keeps its panels as they are.
 */
export function useLowLayout(): ComputedRef<boolean> {
  const { isLow } = useBreakpoints()
  const panel = useDashboardPanel()
  return computed(
    () => isLow.value && (!panel || panel.isDashboardColumn.value),
  )
}
