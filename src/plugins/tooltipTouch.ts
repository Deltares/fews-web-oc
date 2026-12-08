/**
 * A long press opens a `v-tooltip` on a touch screen (#2417).
 *
 * Vuetify's tooltips open on hover and keyboard focus, which a finger does
 * not have, so the text was out of reach on phones and tablets. As on
 * Android, holding a finger on the activator for half a second now opens the
 * tooltip; the next touch anywhere closes it. The hold does not click the
 * activator, so it does not run a button's action. A short tap still clicks.
 *
 * It is a Vuetify default for `VTooltip.activatorProps` (see vuetify.ts), so
 * it applies to every `v-tooltip`, the component and the directive. It only
 * listens to `touchstart`, so a mouse and a keyboard work as before. The hold
 * opens the tooltip through its own `mouseenter` listener, the one a mouse
 * uses, as Vuetify has no other way in from outside the component.
 */

/** How long a finger has to stay down, like Vuetify's own touch hold */
export const holdDuration = 500
/** How far a finger may drift during the hold, in CSS pixels */
const moveTolerance = 10

/** Nested activators get the same event; the innermost one takes it */
const claimed = new WeakSet<Event>()

/** The activator whose tooltip a hold opened */
let opened: HTMLElement | undefined

function hover(element: HTMLElement, type: 'mouseenter' | 'mouseleave') {
  element.dispatchEvent(new MouseEvent(type))
}

function closeOpened() {
  if (!opened) return
  hover(opened, 'mouseleave')
  opened = undefined
}

function onTouchstart(event: TouchEvent) {
  if (event.touches.length > 1 || claimed.has(event)) return
  claimed.add(event)
  if (event.currentTarget instanceof HTMLElement) {
    hold(event.currentTarget, event.touches[0])
  }
}

/** Opens the tooltip of `element` once the finger has been down long enough */
function hold(element: HTMLElement, { clientX, clientY }: Touch) {
  let held = false
  // No text selection and no iOS callout while holding
  const userSelect = element.style.userSelect
  element.style.userSelect = 'none'
  element.style.setProperty('-webkit-touch-callout', 'none')

  const timer = window.setTimeout(() => {
    held = true
    window.getSelection()?.removeAllRanges()
    opened = element
    hover(element, 'mouseenter')
    // The next touch, anywhere, closes it
    document.addEventListener('touchstart', closeOpened, {
      capture: true,
      once: true,
    })
  }, holdDuration)

  function onTouchmove(move: TouchEvent) {
    const touch = move.touches[0]
    const drift = Math.hypot(touch.clientX - clientX, touch.clientY - clientY)
    if (!held && drift > moveTolerance) end()
  }
  function onTouchend(release: TouchEvent) {
    // Cancels the click (and the emulated mouse events) after a hold
    if (held && release.cancelable) release.preventDefault()
    end()
  }
  // Android fires contextmenu for the same long press
  function onContextmenu(menu: Event) {
    if (element.contains(menu.target as Node)) menu.preventDefault()
  }
  function end() {
    window.clearTimeout(timer)
    element.style.userSelect = userSelect
    element.removeEventListener('touchmove', onTouchmove)
    element.removeEventListener('touchend', onTouchend)
    element.removeEventListener('touchcancel', end)
    window.removeEventListener('contextmenu', onContextmenu, true)
  }

  element.addEventListener('touchmove', onTouchmove, { passive: true })
  element.addEventListener('touchend', onTouchend)
  element.addEventListener('touchcancel', end)
  window.addEventListener('contextmenu', onContextmenu, true)
}

export const tooltipTouchActivatorProps = { onTouchstart }
