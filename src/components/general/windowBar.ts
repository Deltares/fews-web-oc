import {
  inject,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import {
  unrefElement,
  useMutationObserver,
  useResizeObserver,
  type MaybeComputedElementRef,
} from '@vueuse/core'

/** A line of the content of a window in its toolbar, in px */
export interface BarLine {
  /** With as much text as it shows in the room that it has */
  width: number
  /** With the least text that still says all that it has to */
  minWidth: number
}

export interface WindowBar {
  /** Whether a line can be in the toolbar, which is in a low window */
  isOpen: Readonly<Ref<boolean>>
  /** Where the line goes, null while it has a row of its own in the content */
  target: Readonly<Ref<HTMLElement | null>>
  /** The most that the line can have, undefined on a row of its own */
  room: Readonly<Ref<number | undefined>>
  /** Set by who fills the target, undefined while there is no line */
  line: Ref<BarLine | undefined>
}

export const windowBarKey: InjectionKey<WindowBar> = Symbol('windowBar')

/** The toolbar of the window that the component is in, to put a line in */
export function useWindowBar(): WindowBar {
  return inject(
    windowBarKey,
    () => ({
      isOpen: ref(false),
      target: shallowRef(null),
      room: ref(),
      line: ref<BarLine>(),
    }),
    true,
  )
}

/**
 * Puts a part of the page in another place while there is a target for it, and
 * back home when there is none. It is the same element with the same state:
 * what has the focus keeps it and what is open stays open.
 */
export function usePlaceOfPart(
  part: Readonly<Ref<HTMLElement | null>>,
  home: Readonly<Ref<HTMLElement | null>>,
  target: Readonly<Ref<HTMLElement | null>>,
): void {
  watch(
    [part, home, target],
    () => {
      const place = target.value ?? home.value
      if (part.value && place) moveTo(part.value, place)
    },
    { flush: 'post' },
  )
  // For Vue to remove it where it had put it
  onBeforeUnmount(() => {
    if (part.value && home.value) moveTo(part.value, home.value)
  })
}

function moveTo(part: HTMLElement, place: HTMLElement): void {
  if (part.parentElement === place) return
  // Not in every browser yet: it moves without taking the element away
  if ('moveBefore' in place && part.isConnected && place.isConnected) {
    place.moveBefore(part, null)
    return
  }
  const active = document.activeElement
  const focused =
    active instanceof HTMLElement && part.contains(active) ? active : undefined
  // Taken away and put back, a popover is closed while its button says it is open
  const popovers =
    'showPopover' in part
      ? [...part.querySelectorAll<HTMLElement>(':popover-open')]
      : []
  place.append(part)
  for (const popover of popovers) popover.showPopover()
  focused?.focus({ preventScroll: true })
}

/** An icon button of size `bar` */
export const BAR_BUTTON = '[data-name="ui-icon-button"][data-size="bar"]'

/** The least width of the title in the row, see `WindowComponent` */
const TITLE_REM = 8

/** A button with an icon is wider for touch, but only where there is room */
function getLeastWidth(item: HTMLElement): number {
  if (!item.matches(BAR_BUTTON)) return item.offsetWidth
  return Number.parseFloat(getComputedStyle(item).minWidth) || item.offsetWidth
}

/**
 * The room for the line in the row of the toolbar, next to its title and its
 * buttons, or undefined when it does not fit there. By the width of those
 * buttons, which is the same for one row and for two, so that it does not go
 * back and forth.
 */
export function useWindowBarRoom(
  toolbar: MaybeComputedElementRef,
  line: Ref<BarLine | undefined>,
): Ref<number | undefined> {
  const room = ref<number>()
  const items = shallowRef<HTMLElement[]>([])

  function update() {
    const bar = unrefElement(toolbar) as HTMLElement | undefined
    if (!bar || !line.value) {
      room.value = undefined
      return
    }
    const { paddingInlineStart, paddingInlineEnd, columnGap } =
      getComputedStyle(bar)
    const gap = Number.parseFloat(columnGap) || 0
    const { fontSize } = getComputedStyle(document.documentElement)
    let used =
      Number.parseFloat(paddingInlineStart) +
      Number.parseFloat(paddingInlineEnd)
    for (const item of items.value) {
      if (item.matches('.window-bar__line, .window-bar__space')) continue
      // Such as an open dialog of one of the buttons
      const { position } = getComputedStyle(item)
      if (position === 'fixed' || position === 'absolute') continue
      if (item.matches('.window-bar__title')) {
        if (item.matches(':empty')) continue
        used += TITLE_REM * Number.parseFloat(fontSize) + gap
      } else if (item.offsetWidth > 0) {
        const { marginInlineStart, marginInlineEnd } = getComputedStyle(item)
        used += getLeastWidth(item) + gap
        used += Number.parseFloat(marginInlineStart) || 0
        used += Number.parseFloat(marginInlineEnd) || 0
      }
    }
    const left = Math.floor(bar.clientWidth - used)
    room.value = left >= line.value.minWidth ? left : undefined
  }

  function findItems() {
    const bar = unrefElement(toolbar)
    items.value = bar ? ([...bar.children] as HTMLElement[]) : []
    update()
  }
  watch(() => unrefElement(toolbar), findItems, { flush: 'post' })
  useMutationObserver(toolbar, findItems, { childList: true })
  useResizeObserver(toolbar, update)
  useResizeObserver(items, update)
  watch(line, update, { flush: 'post' })
  return room
}
