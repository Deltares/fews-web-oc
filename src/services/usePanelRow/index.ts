import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  shallowRef,
  watch,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'
import {
  unrefElement,
  useEventListener,
  useMutationObserver,
  useResizeObserver,
  type MaybeComputedElementRef,
} from '@vueuse/core'
import { BAR_BUTTON } from '@/components/general/windowBar'
import { useDashboardPanel } from '@/services/useDashboardPanel'

/** What a part of the row is in the menu */
export interface PanelMenuEntry {
  id: string
  /** Of a choice: what it is about, such as "Analysis time" */
  name: string
  icon?: string
  disabled?: boolean
  /** An entry without an action or choices is only text */
  action?: () => void
  /** On or off, for a button that stays pressed */
  isOn?: boolean
  choices?: {
    value: string
    name: string
    disabled?: boolean
    /** What also finds it in a long list, which has a search field */
    keywords?: string[]
  }[]
  chosen?: string
  choose?: (value: string) => void
}

/**
 * Which parts of the row of a panel stay the longest. The row of each display
 * has some of them; the order is the same for all.
 */
export const panelRowOrder = {
  mainChoice: 1,
  time: 2,
  edit: 3,
  selection: 4,
  secondSelection: 5,
  mark: 6,
  view: 7,
  download: 8,
  export: 9,
  paper: 10,
  info: 11,
  name: 12,
  fullDisplay: 13,
} as const

export type PanelRowPart = keyof typeof panelRowOrder

interface RowItem {
  order: number
  /** It is always in the row, such as the name of the panel */
  stays: () => boolean
  /** The px that it is shortened to before it goes into the menu */
  keep: () => number | undefined
  element: () => HTMLElement | null | undefined
  entries: () => PanelMenuEntry[]
}

export interface PanelRow {
  register: (item: RowItem) => () => void
  /** What is in the menu now, in the order of the row */
  entries: ComputedRef<PanelMenuEntry[]>
  isMenuOpen: Ref<boolean>
  /** The place of the menu, set by the menu; without a menu nothing moves */
  menu: Ref<HTMLElement | null | undefined>
}

const PANEL_ROW_KEY: InjectionKey<PanelRow | null> = Symbol('panelRow')

/** Out of the row, while what is in it is measured; it keeps the focus */
const MEASURED = 'measured'
/** In the menu */
const COLLAPSED = 'menu'
/** An element that is shortened, but keeps so many px or its own width */
const KEEP = '[data-row-keep]'
/** With so few px more it is not shortened at all */
const WHOLE_PX = 24
/** What it keeps where that does not fit either */
const LEAST_PX = 24
/** Of the buttons of size `bar`, which are wider for touch where there is room */
const BUTTON_WIDTH = '--ui-bar-button-width'
/** Enough of a name to tell it from others */
export const KEEP_NAME_PX = 64

/**
 * Keeps the toolbar of a dashboard panel on one row, whatever its width. What
 * does not fit goes into the menu of `PanelRowMenu`, which is at the end of
 * the row. Outside a dashboard, or without that menu, it does nothing.
 *
 * The parts are in `PanelRowPart` components. In the order of `panelRowOrder`
 * each gets its place when it fits next to those before it, so nothing is in
 * the menu that has room. The browser says what fits: the parts stay in the
 * page, and it depends only on the width of the row and what is in it.
 */
export function providePanelRow(
  toolbar: MaybeComputedElementRef,
): PanelRow | null {
  if (!useDashboardPanel()) return null
  const items = shallowReactive(new Set<RowItem>())
  const collapsed = shallowRef<ReadonlySet<Element>>(new Set())
  const isMenuOpen = ref(false)
  const menu = ref<HTMLElement | null>()
  const row = computed(
    () => unrefElement(toolbar) as HTMLElement | null | undefined,
  )

  function measure() {
    const element = row.value
    if (!element) return
    if (!menu.value) {
      reset(element)
      return
    }
    // Not laid out, such as in a tab that is not shown
    if (!element.clientWidth) return
    element.dataset.panelRow = ''
    const focused = document.activeElement
    const parts: HTMLElement[] = []
    for (const item of inOrder(items)) {
      const part = item.element()
      if (!part || !element.contains(part)) continue
      if (item.stays()) setPlace(part)
      else parts.push(part)
    }
    const next = placeParts(element, parts, menu.value)
    const former = collapsed.value
    if (next.size !== former.size || [...next].some((el) => !former.has(el))) {
      collapsed.value = next
    }
    keepFocus(focused, former, next)
  }

  /** Without the menu, such as when the parts go to another place */
  function reset(element: HTMLElement) {
    if (element.dataset.panelRow === undefined) return
    const focused = document.activeElement
    const hadFocus = !!focused && !!menu.value?.contains(focused)
    delete element.dataset.panelRow
    for (const item of items) setPlace(item.element())
    element.style.removeProperty(BUTTON_WIDTH)
    for (const kept of element.querySelectorAll<HTMLElement>(KEEP)) {
      kept.style.minWidth = ''
    }
    collapsed.value = new Set()
    if (hadFocus) findFocusable(element).at(-1)?.focus({ preventScroll: true })
  }
  // The element can stay when it is no longer the row
  watch(row, (_, former) => former && reset(former), { flush: 'post' })

  /** The focus goes along into the menu and back */
  function keepFocus(
    focused: Element | null,
    former: ReadonlySet<Element>,
    next: ReadonlySet<Element>,
  ) {
    if (!focused) return
    const isInMenu = [...next].some(
      (part) => part.contains(focused) && !focused.closest('[popover]'),
    )
    if (isInMenu) {
      findFocusable(menu.value)[0]?.focus({ preventScroll: true })
      return
    }
    // The menu goes with the last part that comes back out of it
    if (next.size > 0 || !menu.value?.contains(focused)) return
    const [back] = [...former].flatMap((part) => findFocusable(part))
    const other = findFocusable(row.value).at(-1)
    ;(back ?? other)?.focus({ preventScroll: true })
  }

  useResizeObserver(row, measure)
  useResizeObserver(
    () =>
      [...items]
        .map((item) => item.element())
        .filter((element) => !!element) as HTMLElement[],
    measure,
  )
  // Names, buttons and choices come and go
  useMutationObserver(row, measure, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  watch(
    [
      row,
      menu,
      () => [...items].map((item) => `${item.stays()} ${item.keep()}`).join(),
    ],
    measure,
    { flush: 'post' },
  )

  // What was opened from the menu gives the focus back to its own button,
  // which is out of sight and can't have it
  useEventListener(
    row,
    ['toggle', 'close'],
    ({ target }) => {
      const isOfPart = [...collapsed.value].some((part) =>
        part.contains(target as Node),
      )
      if (!isOfPart) return
      requestAnimationFrame(() => {
        const { activeElement } = document
        if (activeElement && activeElement !== document.body) return
        findFocusable(menu.value)[0]?.focus({ preventScroll: true })
      })
    },
    { capture: true },
  )

  const entries = computed(() =>
    inOrder(items)
      .filter((item) => {
        const element = item.element()
        return !!element && collapsed.value.has(element)
      })
      .flatMap((item) => item.entries()),
  )
  watch(entries, ({ length }) => {
    if (length === 0) isMenuOpen.value = false
  })

  const panelRow: PanelRow = {
    register: (item) => {
      items.add(item)
      return () => items.delete(item)
    },
    entries,
    isMenuOpen,
    menu,
  }
  provide(PANEL_ROW_KEY, panelRow)
  return panelRow
}

const inOrder = (items: Iterable<RowItem>) =>
  [...items].toSorted((a, b) => a.order - b.order)

function findFocusable(element: Element | null | undefined): HTMLElement[] {
  const all = element?.querySelectorAll<HTMLElement>(
    ':is(button, a[href], input):not([tabindex="-1"]), [tabindex="0"]',
  )
  return [...(all ?? [])].filter((control) =>
    control.checkVisibility({ visibilityProperty: true }),
  )
}

/** Gives the parts their place and returns those that are in the menu */
function placeParts(
  row: HTMLElement,
  parts: HTMLElement[],
  menu: HTMLElement,
): Set<HTMLElement> {
  const shortened = [...row.querySelectorAll<HTMLElement>(KEEP)]
  for (const element of shortened) {
    element.style.minWidth = 'max-content'
    const own = Math.ceil(element.getBoundingClientRect().width)
    const keep = Number(element.dataset.rowKeep)
    // One or two letters less would not make the difference
    element.style.minWidth = `${own - keep <= WHOLE_PX ? own : keep}px`
  }
  // The menu is in the last element of the row. Not by the scroll width: the
  // area that a finger can hit goes on past a small button
  const end = menu.parentElement ?? menu
  const { paddingLeft, paddingRight } = getComputedStyle(row)
  const fits = () => {
    const outer = row.getBoundingClientRect()
    const inner = end.getBoundingClientRect()
    return (
      inner.left >= outer.left + Number.parseFloat(paddingLeft) - 1 &&
      inner.right <= outer.right - Number.parseFloat(paddingRight) + 1
    )
  }

  // With small buttons, so that a wider one puts nothing in the menu
  row.style.removeProperty(BUTTON_WIDTH)
  setPlace(menu, MEASURED)
  for (const part of parts) setPlace(part)
  if (fits()) {
    setPlace(menu, COLLAPSED)
    widenButtons(row, fits)
    return new Set()
  }
  setPlace(menu)
  for (const part of parts) setPlace(part, MEASURED)
  // The buttons that stay need all of it
  if (!fits()) {
    for (const element of shortened) element.style.minWidth = `${LEAST_PX}px`
  }
  const inMenu = new Set<HTMLElement>()
  for (const part of parts) {
    // Has nothing to show now, such as a mark
    if (part.childElementCount === 0) {
      setPlace(part)
      continue
    }
    setPlace(part)
    if (fits()) continue
    setPlace(part, MEASURED)
    inMenu.add(part)
  }
  for (const part of inMenu) setPlace(part, COLLAPSED)
  widenButtons(row, fits)
  return inMenu
}

/**
 * Gives the buttons of size `bar` the room that is left, up to their full
 * width. Nothing goes into the menu for it, and no text gets shorter.
 */
function widenButtons(row: HTMLElement, fits: () => boolean): void {
  const button = [...row.querySelectorAll<HTMLElement>(BAR_BUTTON)].find(
    (button) => !button.closest('[data-row-place]'),
  )
  if (!button) return
  const { minWidth, maxWidth } = getComputedStyle(button)
  const least = Number.parseFloat(minWidth)
  const most = Number.parseFloat(maxWidth)
  if (Number.isNaN(most) || most <= least) return

  const getWidth = (text: Element) => text.getBoundingClientRect().width
  const texts = [...row.querySelectorAll<HTMLElement>(KEEP)]
    .filter((text) => !text.closest('[data-row-place]'))
    .map((text) => ({ text, former: getWidth(text) }))
  const hasRoom = (width: number) => {
    row.style.setProperty(BUTTON_WIDTH, `${width}px`)
    return (
      fits() &&
      texts.every(({ text, former }) => getWidth(text) >= former - 0.1)
    )
  }
  if (hasRoom(most)) return
  let width = least
  for (let step = (most - least) / 2; step >= 0.25; step /= 2) {
    if (hasRoom(width + step)) width += step
  }
  row.style.setProperty(BUTTON_WIDTH, `${width}px`)
}

function setPlace(element: HTMLElement | null | undefined, place?: string) {
  if (!element) return
  if (place) element.dataset.rowPlace = place
  else delete element.dataset.rowPlace
}

/** The row of the toolbar that the component is in, null outside a dashboard */
export function usePanelRow(): PanelRow | null {
  return inject(PANEL_ROW_KEY, null)
}

/** Makes an element a part of the row that can go into the menu */
export function usePanelRowPart(
  part: PanelRowPart,
  item: Omit<RowItem, 'order'>,
): PanelRow | null {
  const row = usePanelRow()
  if (row) {
    onScopeDispose(row.register({ order: panelRowOrder[part], ...item }))
  }
  return row
}
