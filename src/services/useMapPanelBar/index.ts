import { computed, ref, watch, type Ref } from 'vue'
import {
  unrefElement,
  useElementSize,
  useResizeObserver,
  type MaybeComputedElementRef,
} from '@vueuse/core'
import type { DashboardPanel } from '@/services/useDashboardPanel'
import { KEEP_NAME_PX, providePanelRow } from '@/services/usePanelRow'
import { usePhoneControls } from '@/services/usePhoneControls'

/** Below this width the controls would cover too much of the map */
const BAR_BELOW_PX = 480

interface Options {
  panel: DashboardPanel | null
  /** The controls while they are over the map */
  controls: MaybeComputedElementRef
  /** The element above the map */
  mapHeader: Ref<HTMLElement | undefined>
}

/**
 * The controls of a map in a dashboard panel. In a narrow panel, or when they
 * need more than one row or leave no room for the name, they are on one row above it: one
 * button for all of the layer, one for the locations, and a menu for what does
 * not fit, see `usePanelRow`. They then cover nothing of the map.
 */
export function useMapPanelBar({ panel, controls, mapHeader }: Options) {
  const phone = usePhoneControls()
  /** From this width the controls fit on one row over the map */
  const barBelow = ref(BAR_BELOW_PX)
  const isInPanelBar = computed(() => {
    if (!panel) return false
    if (phone.value) return true
    return panel.width.value > 0 && panel.width.value < barBelow.value
  })

  function findRows() {
    const element = unrefElement(controls)
    if (!panel || isInPanelBar.value || !element) return
    const boxes = [...element.children]
      .map((child) => child.getBoundingClientRect())
      .filter(({ width }) => width > 0)
    const isWrapped = boxes.some(({ top }) => top >= boxes[0].bottom)
    const isNameCut = [
      ...element.querySelectorAll<HTMLElement>('[data-row-keep]'),
    ].some(
      ({ clientWidth, scrollWidth }) =>
        clientWidth < scrollWidth && clientWidth < KEEP_NAME_PX,
    )
    // Remembered, so that it does not go back and forth
    if (isWrapped || isNameCut)
      barBelow.value = Math.ceil(panel.width.value) + 1
  }
  useResizeObserver(() => (panel ? unrefElement(controls) : null), findRows)
  // The controls can have become fewer
  watch(
    () => panel?.enlarged.value,
    () => (barBelow.value = BAR_BELOW_PX),
  )

  providePanelRow(() => (isInPanelBar.value ? mapHeader.value : null))

  const filterHost = ref<HTMLElement | null>(null)
  const { height: filterHeight } = useElementSize(filterHost, undefined, {
    box: 'border-box',
  })

  return {
    isInPanelBar,
    /** All of the layer is behind one button in the bar */
    phoneControls: computed(() =>
      isInPanelBar.value ? ('button' as const) : phone.value,
    ),
    /** Where the bar says what is hidden, over the map */
    filterHost,
    filterHeight,
  }
}
