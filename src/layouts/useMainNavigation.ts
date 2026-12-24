import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { breakpoints } from '@/services/useBreakpoints'
import type { NavigationMode } from './navigationMode'

/** In px; the most that a side panel takes by default on a laptop */
export const LAPTOP_SIDE_PANEL_WIDTH = 380

/** From 1024px up to 1535px a full navigation and a panel leave too little */
export function isLaptopWidth(width: number): boolean {
  return width >= breakpoints.lg && width < breakpoints['2xl']
}

/**
 * The state of the main navigation. On a laptop it collapses to its rail
 * while a side panel is open, unless the user opens it; when the panel closes
 * it is what it was before. Without hover the icons of a rail can't be read,
 * so there it closes. The setting of the user is never written.
 */
export function useMainNavigation(options: {
  /** How the navigation shows without a side panel */
  mode: MaybeRefOrGetter<NavigationMode>
  width: MaybeRefOrGetter<number>
  sidePanelOpen: MaybeRefOrGetter<boolean>
  canHover: MaybeRefOrGetter<boolean>
}) {
  const baseMode = computed(() => toValue(options.mode))
  const baseOpen = ref(baseMode.value !== 'hidden')
  /** Opened by the user next to the side panel, until that closes */
  const openedByHand = ref(false)

  const makesRoom = computed(
    () =>
      toValue(options.sidePanelOpen) &&
      isLaptopWidth(toValue(options.width)) &&
      baseMode.value === 'full',
  )

  watch(
    () => toValue(options.sidePanelOpen),
    (open) => {
      if (!open) openedByHand.value = false
    },
  )

  const mode = computed<NavigationMode>(() =>
    makesRoom.value && !openedByHand.value ? 'rail' : baseMode.value,
  )
  const open = computed({
    get: () => {
      if (!makesRoom.value) return baseOpen.value
      return openedByHand.value || (toValue(options.canHover) && baseOpen.value)
    },
    set: (value) => {
      baseOpen.value = value
    },
  })
  const expanded = computed(() =>
    makesRoom.value ? openedByHand.value : baseOpen.value,
  )

  function toggle() {
    if (makesRoom.value) openedByHand.value = !openedByHand.value
    else baseOpen.value = !baseOpen.value
  }

  return { mode, open, expanded, toggle }
}
