import { computed, effectScope, readonly, ref, watch, type Ref } from 'vue'
import { useEventListener, useMediaQuery, useWindowSize } from '@vueuse/core'
import { takesText } from '@/lib/shortcuts/keyTargets'

/**
 * Tailwind CSS's default breakpoints (min-width, in CSS pixels), the same as
 * the `tw:sm:` … `tw:2xl:` variants. Vuetify's differ, see
 * docs/adr/0001-ui-component-library.md.
 */
export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
} as const

export type BreakpointName = 'xs' | keyof typeof breakpoints

/**
 * Below this breakpoint (768px) the layout is the one for phones and small
 * tablets in portrait; a tablet in landscape gets the desktop layout.
 */
export const mobileBreakpoint = 'md' satisfies keyof typeof breakpoints

/**
 * Below this height a window is low, with every pointer: a phone on its side,
 * a tiled window, a laptop at 200% zoom. The only place with this limit.
 */
export const lowWindowHeight = 500

/** Whether a height is that of a low window, whatever makes it low */
export const isLowHeight = (height: number) => height < lowWindowHeight

interface SharedState {
  width: Ref<number>
  height: Ref<number>
  isLow: Ref<boolean>
  coarsePointer: Ref<boolean>
  canHover: Ref<boolean>
}

/*
 * Shared by the whole application, like the theme: one resize listener and
 * one listener per media query, in a detached scope, so they live as long as
 * the page and not as long as the first component that asked for them.
 */
let shared: SharedState | undefined

/** The keyboard of a phone leaves the screen some time after its field */
const KEYBOARD_CLOSE_MS = 500

/** The focus is in a field to type in, also one of a micro frontend */
export function isTyping(): boolean {
  let element = document.activeElement
  while (element?.shadowRoot?.activeElement) {
    element = element.shadowRoot.activeElement
  }
  return takesText(element)
}

/**
 * Whether the window is low. The keyboard on a screen makes it low too, which
 * must not change the page around the field that is typed in. So with a finger
 * the window does not become low while such a field has the focus, unless its
 * width changes as well: then the screen was turned.
 */
function trackLow(
  width: Ref<number>,
  height: Ref<number>,
  coarsePointer: Ref<boolean>,
): Ref<boolean> {
  const isLow = ref(isLowHeight(height.value))
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastWidth = width.value

  function update() {
    const isTurned = width.value !== lastWidth
    lastWidth = width.value
    const isKeyboard = coarsePointer.value && !isTurned && isTyping()
    if (isLowHeight(height.value) && isKeyboard) return
    isLow.value = isLowHeight(height.value)
  }
  // Not at once: the width and the height change one after the other
  watch([width, height], update)
  useEventListener(globalThis.document, 'focusout', () => {
    clearTimeout(timer)
    timer = setTimeout(update, KEYBOARD_CLOSE_MS)
  })
  return isLow
}

function state(): SharedState {
  shared ??= effectScope(true).run(() => {
    const { width, height } = useWindowSize()
    const coarsePointer = useMediaQuery('(pointer: coarse)')
    return {
      width,
      height,
      isLow: trackLow(width, height, coarsePointer),
      coarsePointer,
      // No hover for a finger; a stylus or a mouse next to a touch screen can
      // still hover, so this is not simply the opposite of coarsePointer
      canHover: useMediaQuery('(hover: hover)'),
    }
  })!
  return shared
}

/**
 * How the user points: with a finger (`coarsePointer`) or a mouse, and
 * whether the primary pointer can hover. Use it for behaviour; for sizes use
 * the density tokens, which already follow the pointer.
 */
export function useInputModality() {
  const { coarsePointer, canHover } = state()
  return {
    coarsePointer: readonly(coarsePointer),
    canHover: readonly(canHover),
  }
}

/**
 * The window size in Tailwind breakpoints, a small replacement for Vuetify's
 * `useDisplay()`. `xAndUp` is `width >= x`, `xAndDown` is `width < next(x)`,
 * so `smAndDown` is true for `xs` and `sm`, like in Vuetify.
 */
export function useBreakpoints() {
  const { width, height, isLow } = state()
  const atLeast = (px: number) => computed(() => width.value >= px)
  const below = (px: number) => computed(() => width.value < px)

  const name = computed<BreakpointName>(() => {
    if (width.value >= breakpoints['2xl']) return '2xl'
    if (width.value >= breakpoints.xl) return 'xl'
    if (width.value >= breakpoints.lg) return 'lg'
    if (width.value >= breakpoints.md) return 'md'
    if (width.value >= breakpoints.sm) return 'sm'
    return 'xs'
  })

  return {
    width: readonly(width),
    height: readonly(height),
    name,
    xs: below(breakpoints.sm),
    smAndUp: atLeast(breakpoints.sm),
    mdAndUp: atLeast(breakpoints.md),
    lgAndUp: atLeast(breakpoints.lg),
    xlAndUp: atLeast(breakpoints.xl),
    smAndDown: below(breakpoints.md),
    mdAndDown: below(breakpoints.lg),
    lgAndDown: below(breakpoints.xl),
    /** A phone or portrait tablet sized window: narrower than `md` (768px). */
    mobile: below(breakpoints[mobileBreakpoint]),
    /**
     * A window lower than `lowWindowHeight` (500px), with every pointer. Not
     * because of the keyboard on the screen.
     */
    isLow: readonly(isLow),
    thresholds: breakpoints,
    ...useInputModality(),
  }
}
