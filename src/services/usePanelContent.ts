import { onScopeDispose, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import type { ColumnContentKind } from '@/lib/dashboard/column'
import { useDashboardPanel } from '@/services/useDashboardPanel'

type MaybeElement = MaybeRefOrGetter<HTMLElement | null | undefined>

/**
 * Says what the panel of a dashboard needs to show all of its content, for its
 * height in one column. Outside a dashboard it does nothing.
 *
 * @param scroller the element that takes the height that the panel has left
 * @param getHeight the height that the scroller needs in px, or undefined when
 * it is not known
 * @param content elements whose size changes that height
 * @param getAroundPlot what a chart has around its plot, see `ColumnContent`
 */
export function usePanelContent(
  kind: ColumnContentKind,
  scroller: MaybeElement,
  getHeight: () => number | undefined,
  content?: MaybeElement,
  getAroundPlot?: () => number | undefined,
): void {
  const panel = useDashboardPanel()
  if (!panel) return
  /** The toolbar and what else is around the scroller */
  const rest = ref<number>()
  const revision = ref(0)
  function measure() {
    const element = toValue(scroller)
    const card = element?.closest<HTMLElement>('.dashboard-panel')
    // Not in view, such as another tab
    rest.value =
      card && element?.offsetHeight
        ? card.offsetHeight - element.offsetHeight
        : undefined
    revision.value += 1
  }
  useResizeObserver([() => toValue(scroller), () => toValue(content)], measure)
  onScopeDispose(
    panel.registerContent(() => {
      // Read first: the height can be that of an element, which is not reactive
      if (revision.value === 0) return undefined
      const height = getHeight()
      if (rest.value === undefined || height === undefined) return undefined
      return {
        kind,
        height: rest.value + height,
        rest: rest.value,
        aroundPlot: getAroundPlot?.(),
      }
    }),
  )
}
