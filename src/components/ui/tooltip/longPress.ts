/**
 * A long press that opens a tooltip on a touch screen, as on Android: hold a
 * finger on the trigger for half a second and the tooltip opens; the next
 * touch anywhere closes it. A hold that opened the tooltip does not click the
 * trigger, so a button's action does not run. A short tap clicks as usual. A
 * drag or a second finger cancels the hold. The same behaviour as
 * src/plugins/tooltipTouch.ts for `v-tooltip`, for `UiTooltip`.
 */

export const holdDuration = 500
/** How far a finger may drift during the hold, in CSS pixels */
export const moveTolerance = 10

const savedStyles = [
  'user-select',
  '-webkit-user-select',
  '-webkit-touch-callout',
]

/** Nested triggers get the same event; the innermost one takes it */
const claimed = new WeakSet<Event>()

export interface LongPressOptions {
  open: () => void
  close: () => void
  isOpen: () => boolean
}

export interface LongPress {
  /** Trigger props: merge them into the props of the trigger element */
  props: { onTouchstart: (event: TouchEvent) => void }
  /** Cancels a running hold and its listeners, e.g. on unmount */
  stop: () => void
}

export function createLongPress({
  open,
  close,
  isOpen,
}: LongPressOptions): LongPress {
  let cleanup: (() => void) | undefined

  function closeOnNextTouch() {
    document.removeEventListener('touchstart', closeOnNextTouch, true)
    close()
  }

  function hold(element: HTMLElement, { clientX, clientY }: Touch) {
    let held = false
    const saved = savedStyles.map((name) =>
      element.style.getPropertyValue(name),
    )
    for (const name of savedStyles) element.style.setProperty(name, 'none')

    const timer = window.setTimeout(() => {
      held = true
      window.getSelection()?.removeAllRanges()
      open()
      document.addEventListener('touchstart', closeOnNextTouch, true)
    }, holdDuration)

    function onTouchmove(move: TouchEvent) {
      if (move.touches.length > 1) return end()
      const touch = move.touches[0]
      const drift = Math.hypot(touch.clientX - clientX, touch.clientY - clientY)
      if (!held && drift > moveTolerance) end()
    }
    function onTouchend(release: TouchEvent) {
      if (held && release.cancelable && isOpen()) release.preventDefault()
      end()
    }
    // Android fires contextmenu for the same long press
    function onContextmenu(menu: Event) {
      if (element.contains(menu.target as Node)) menu.preventDefault()
    }
    function onSecondTouch(touch: TouchEvent) {
      if (touch.touches.length > 1) end()
    }
    function end() {
      window.clearTimeout(timer)
      savedStyles.forEach((name, i) => {
        if (saved[i]) element.style.setProperty(name, saved[i])
        else element.style.removeProperty(name)
      })
      document.removeEventListener('touchstart', onSecondTouch, true)
      element.removeEventListener('touchmove', onTouchmove)
      element.removeEventListener('touchend', onTouchend)
      element.removeEventListener('touchcancel', end)
      window.removeEventListener('contextmenu', onContextmenu, true)
      cleanup = undefined
    }

    document.addEventListener('touchstart', onSecondTouch, true)
    element.addEventListener('touchmove', onTouchmove, { passive: true })
    element.addEventListener('touchend', onTouchend)
    element.addEventListener('touchcancel', end)
    window.addEventListener('contextmenu', onContextmenu, true)
    cleanup = end
  }

  function onTouchstart(event: TouchEvent) {
    if (event.touches.length > 1 || claimed.has(event)) return
    claimed.add(event)
    cleanup?.()
    if (event.currentTarget instanceof HTMLElement) {
      hold(event.currentTarget, event.touches[0])
    }
  }

  return {
    props: { onTouchstart },
    stop() {
      cleanup?.()
      document.removeEventListener('touchstart', closeOnNextTouch, true)
    },
  }
}
