import {
  inject,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from 'vue'
import {
  unrefElement,
  useMutationObserver,
  useResizeObserver,
  type MaybeComputedElementRef,
} from '@vueuse/core'

/** A line of the content of a window in its toolbar, in px */
export interface BarLine {
  /** With all of its text */
  width: number
  /** With the least text that still says all that it has to */
  minWidth: number
}

export interface WindowBar {
  /** Where the line goes; absent in a window that is not low */
  target: Readonly<ShallowRef<HTMLElement | null>>
  /** Set by who fills the target, undefined while there is no line */
  line: Ref<BarLine | undefined>
}

export const windowBarKey: InjectionKey<WindowBar> = Symbol('windowBar')

/** The toolbar of the window that the component is in, to put a line in */
export function useWindowBar(): WindowBar {
  return inject(
    windowBarKey,
    () => ({ target: shallowRef(null), line: ref<BarLine>() }),
    true,
  )
}

/** The least width of the title in the row, see `WindowComponent` */
const TITLE_REM = 8

/**
 * Whether the line fits in the row of the toolbar, next to its title and its
 * buttons. By the width of those buttons, which is the same for one row and
 * for two, so that it does not go back and forth.
 */
export function useWindowBarRow(
  toolbar: MaybeComputedElementRef,
  line: Ref<BarLine | undefined>,
): Ref<boolean> {
  const isOneRow = ref(false)
  const items = shallowRef<HTMLElement[]>([])

  function update() {
    const bar = unrefElement(toolbar) as HTMLElement | undefined
    if (!bar || !line.value) {
      isOneRow.value = false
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
      if (item.matches('.window-bar__title')) {
        if (item.matches(':empty')) continue
        used += TITLE_REM * Number.parseFloat(fontSize) + gap
      } else if (item.offsetWidth > 0) {
        const { marginInlineStart, marginInlineEnd } = getComputedStyle(item)
        used += item.offsetWidth + gap
        used += Number.parseFloat(marginInlineStart) || 0
        used += Number.parseFloat(marginInlineEnd) || 0
      }
    }
    isOneRow.value = used + line.value.minWidth <= bar.clientWidth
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
  return isOneRow
}
