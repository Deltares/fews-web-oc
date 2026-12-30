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

const TITLE = '.window-bar__title'

/** The least width of the title in the row, see `WindowComponent` */
const TITLE_REM = 8

/** The letters that a cut off title keeps next to the buttons, in px */
const TITLE_TEXT_PX = 110

/** The text of a title, which is cut off when it does not fit */
const TITLE_TEXT = '[data-title-text]'

/** What a title needs next to the buttons: all of it, or enough to know it by */
function getTitleWidth(item: HTMLElement): number {
  const text = item.querySelector<HTMLElement>(TITLE_TEXT)
  const content = item.firstElementChild
  if (!content) return 0
  if (!text || !(content instanceof HTMLElement)) return Infinity
  const around = content.offsetWidth - text.clientWidth
  return around + Math.min(text.scrollWidth, TITLE_TEXT_PX)
}

/** A button with an icon is wider for touch, but only where there is room */
function getLeastWidth(item: HTMLElement): number {
  if (!item.matches(BAR_BUTTON)) return item.offsetWidth
  return Number.parseFloat(getComputedStyle(item).minWidth) || item.offsetWidth
}

/** The width that a button with an icon has when there is room */
function getMostWidth(item: HTMLElement): number {
  if (!item.matches(BAR_BUTTON)) return item.offsetWidth
  return Number.parseFloat(getComputedStyle(item).maxWidth) || item.offsetWidth
}

/** What the parts of the toolbar take, without its title and its line */
function getUsedWidth(
  bar: HTMLElement,
  items: HTMLElement[],
  getItemWidth: (item: HTMLElement) => number,
): number {
  const style = getComputedStyle(bar)
  const gap = Number.parseFloat(style.columnGap) || 0
  let used =
    Number.parseFloat(style.paddingInlineStart) +
    Number.parseFloat(style.paddingInlineEnd)
  for (const item of items) {
    if (item.matches(`.window-bar__line, ${TITLE}`)) continue
    // Such as an open dialog of one of the buttons
    const { position, marginInlineStart, marginInlineEnd } =
      getComputedStyle(item)
    if (position === 'fixed' || position === 'absolute') continue
    // It has no width in a full row, but a gap
    if (item.matches('.window-bar__space')) {
      if (item.offsetParent) used += gap
      continue
    }
    if (item.offsetWidth === 0) continue
    used += getItemWidth(item) + gap
    used += Number.parseFloat(marginInlineStart) || 0
    used += Number.parseFloat(marginInlineEnd) || 0
  }
  return used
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

  function update() {
    const bar = unrefElement(toolbar) as HTMLElement | undefined
    if (!bar || !line.value) {
      room.value = undefined
      return
    }
    let used = getUsedWidth(bar, items.value, getLeastWidth)
    if (items.value.some((item) => item.matches(`${TITLE}:not(:empty)`))) {
      const { fontSize } = getComputedStyle(document.documentElement)
      const gap = Number.parseFloat(getComputedStyle(bar).columnGap) || 0
      used += TITLE_REM * Number.parseFloat(fontSize) + gap
    }
    const left = Math.floor(bar.clientWidth - used)
    room.value = left >= line.value.minWidth ? left : undefined
  }

  const items = useBarItems(toolbar, update)
  watch(line, update, { flush: 'post' })
  return room
}

/** The parts of a toolbar, with an update when one comes, goes or resizes */
function useBarItems(
  toolbar: MaybeComputedElementRef,
  update: () => void,
): Readonly<Ref<HTMLElement[]>> {
  const items = shallowRef<HTMLElement[]>([])
  function findItems() {
    const bar = unrefElement(toolbar)
    items.value = bar ? ([...bar.children] as HTMLElement[]) : []
    update()
  }
  watch(() => unrefElement(toolbar), findItems, { flush: 'post' })
  useMutationObserver(toolbar, findItems, { childList: true })
  useResizeObserver(toolbar, update)
  useResizeObserver(items, update)
  return items
}

/**
 * Whether the title fits in the row of the buttons: whole, or with enough of
 * it. By the width of the buttons and of the whole title, which are the same
 * for one row and for two, so that it does not go back and forth.
 */
export function useIsTitleBeside(
  toolbar: MaybeComputedElementRef,
): Ref<boolean> {
  const isBeside = ref(false)
  function update() {
    const bar = unrefElement(toolbar) as HTMLElement | undefined
    // Not laid out, such as in a tab that is not shown
    if (!bar?.clientWidth) return
    const title = items.value.find((item) => item.matches(TITLE))
    isBeside.value =
      !!title &&
      getUsedWidth(bar, items.value, getMostWidth) + getTitleWidth(title) <=
        bar.clientWidth
  }
  const items = useBarItems(toolbar, update)
  // Another title does not always resize it
  useMutationObserver(toolbar, update, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  return isBeside
}
