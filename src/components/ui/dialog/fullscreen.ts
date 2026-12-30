import {
  breakpoints,
  isLowHeight,
  mobileBreakpoint,
} from '@/services/useBreakpoints'

export type UiDialogFullscreen = boolean | 'auto'

/**
 * Whether a dialog fills the window: always, never, or for `auto` on phone
 * sized windows (narrower than `md`), and in low windows with a finger, like a
 * phone in landscape. By the height as it is, also with the keyboard on the
 * screen: the dialog needs all of what is left.
 */
export function isFullscreen(
  fullscreen: UiDialogFullscreen,
  window: { width: number; height: number; coarsePointer: boolean },
): boolean {
  if (fullscreen !== 'auto') return fullscreen
  if (window.width < breakpoints[mobileBreakpoint]) return true
  return window.coarsePointer && isLowHeight(window.height)
}
