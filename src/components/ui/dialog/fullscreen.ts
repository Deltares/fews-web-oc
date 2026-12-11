import { breakpoints, mobileBreakpoint } from '@/services/useBreakpoints'

export type UiDialogFullscreen = boolean | 'auto'

/** Below this window height a landscape phone counts as small too */
export const shortWindowHeight = 500

/**
 * Whether a dialog fills the window: always, never, or for `auto` on phone
 * sized windows (narrower than `md`), and in short windows with a finger,
 * like a phone in landscape.
 */
export function isFullscreen(
  fullscreen: UiDialogFullscreen,
  window: { width: number; height: number; coarsePointer: boolean },
): boolean {
  if (fullscreen !== 'auto') return fullscreen
  if (window.width < breakpoints[mobileBreakpoint]) return true
  return window.coarsePointer && window.height < shortWindowHeight
}
