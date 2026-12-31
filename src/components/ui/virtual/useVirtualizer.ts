import {
  computed,
  nextTick,
  onBeforeUnmount,
  onUpdated,
  ref,
  shallowRef,
  triggerRef,
  watch,
  type CSSProperties,
  type Ref,
  type WatchSource,
} from 'vue'
import {
  createVirtualizer,
  type VirtualAlign,
  type VirtualItem,
} from '@ui-sdk/core'
import { useEventListener } from '@vueuse/core'

export { cssLength } from '../layout/length'
export type { VirtualItem }

/**
 * The style of a rendered row: absolutely positioned at its `start`, for rows
 * that can't take Tailwind classes, like a component's own root
 */
export function rowStyle(start: number): CSSProperties {
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    transform: `translateY(${start}px)`,
  }
}

/**
 * The size an element takes up in layout, its border box without the
 * transforms of its ancestors
 */
function layoutSize(
  el: HTMLElement,
  axis: 'width' | 'height',
  fallback: number,
): number {
  const style = getComputedStyle(el)
  const size = Number.parseFloat(style[axis])
  // `auto`: the element has no box of its own, like an inline one
  if (Number.isNaN(size)) return fallback
  if (style.boxSizing === 'border-box') return size
  const edges =
    axis === 'height'
      ? [
          style.paddingTop,
          style.paddingBottom,
          style.borderTopWidth,
          style.borderBottomWidth,
        ]
      : [
          style.paddingLeft,
          style.paddingRight,
          style.borderLeftWidth,
          style.borderRightWidth,
        ]
  return edges.reduce(
    (total, edge) => total + (Number.parseFloat(edge) || 0),
    size,
  )
}

/**
 * ui-sdk's virtualizer measures a row with `getBoundingClientRect`, which
 * includes the transforms of its ancestors: a row measured while a dialog
 * scales in (95% → 100%) comes out a little smaller, and differently in every
 * frame. When its ResizeObserver then finds the row a different size, the
 * rows move and new ones render while the observer is still delivering, and
 * observing those reports "ResizeObserver loop completed with undelivered
 * notifications" (#2508). A row takes up its layout size in the list, so the
 * virtualizer gets that, until the returned function runs. Other code that
 * reads the row's rect meanwhile gets the layout size too (the position is
 * still the real one).
 */
function measureLayout(el: HTMLElement): () => void {
  el.getBoundingClientRect = () => {
    const rect = HTMLElement.prototype.getBoundingClientRect.call(el)
    return new DOMRect(
      rect.x,
      rect.y,
      layoutSize(el, 'width', rect.width),
      layoutSize(el, 'height', rect.height),
    )
  }
  return () => {
    Reflect.deleteProperty(el, 'getBoundingClientRect')
  }
}

export interface UseVirtualizerOptions {
  /** How many rows there are; read reactively */
  count: () => number
  /** The height of a row before it is measured, in pixels; read reactively */
  estimate: () => number
  /** A stable key per row, so a measured height follows its row */
  key?: (index: number) => string
  /** Rows rendered past each edge @default 4 */
  overscan?: number
  /** More rows to keep rendered wherever the scroller is */
  keep?: () => readonly number[]
  /** Runs once per count when the end comes near, to load more */
  onEnd?: () => void
  /** Text find in page should find in rows that aren't rendered */
  findable?: (index: number) => string
  /** Changes that move rows without changing their count, like a new sort */
  deps?: WatchSource
  /**
   * When the rows change, the one in view with the highest rank above 0 stays
   * at its place. Its key has to be the same after the change.
   */
  placeRank?: (index: number, isAtTop: boolean) => number
}

/**
 * Renders only the rows of a long list that are in view, on the virtualizer of
 * ui-sdk.dev. Bind `scroller` to the element that scrolls, render `rows`
 * absolutely positioned (at `start`) in a box `size` tall, with
 * `data-index` and `:ref="measure(index)"` on each.
 *
 * The row with focus stays rendered while it is scrolled away, so the
 * keyboard never drops focus to the page.
 */
export function useVirtualizer(options: UseVirtualizerOptions) {
  const scroller: Ref<HTMLElement | null> = ref(null)
  const focused = ref<number | null>(null)
  let focusedKey: string | undefined

  const virtualizer = createVirtualizer({
    count: options.count,
    estimate: () => options.estimate(),
    key: options.key,
    overscan: options.overscan,
    keep: () => {
      const extra = options.keep?.() ?? []
      return focused.value === null ? extra : [focused.value, ...extra]
    },
    onEnd: options.onEnd,
    findable: options.findable,
  })

  const snapshot = shallowRef<VirtualItem[]>(virtualizer.items())
  // The virtualizer refreshes after a render. Until then each row has the index
  // that its key has now, else it would render as another one and lose its focus
  // and state. Rows that are gone must not render.
  const rows = computed(() => {
    const count = options.count()
    const isCurrent = ({ index, key }: VirtualItem) =>
      index < count && rowKey(index) === key
    if (snapshot.value.every(isCurrent)) return snapshot.value
    const indexes = indexesOf(snapshot.value.map(({ key }) => key))
    return snapshot.value.flatMap((row) => {
      const index = indexes.get(row.key)
      return index === undefined ? [] : [{ ...row, index }]
    })
  })
  const size = ref(virtualizer.size())
  // The virtualizer only tells the position of the rows it renders. Keep the
  // sizes it measured, to know that of the others too.
  const sizes = shallowRef(new Map<string, number>())
  function rowKey(index: number): string {
    return options.key?.(index) ?? String(index)
  }
  /** Where the rows with these keys are now, for those that are there */
  function indexesOf(keys: readonly string[]): Map<string, number> {
    const wanted = new Set(keys)
    const indexes = new Map<string, number>()
    const count = options.count()
    for (let i = 0; i < count && indexes.size < wanted.size; i++) {
      const key = rowKey(i)
      if (wanted.has(key) && !indexes.has(key)) indexes.set(key, i)
    }
    return indexes
  }
  function rememberSizes() {
    const count = options.count()
    let changed = false
    for (const row of virtualizer.items()) {
      if (row.index >= count) continue
      const key = rowKey(row.index)
      if ((sizes.value.get(key) ?? options.estimate()) === row.size) continue
      sizes.value.set(key, row.size)
      changed = true
    }
    if (changed) triggerRef(sizes)
  }
  /** Where each row starts; only computed when it is used */
  const offsets = computed(() => {
    const known = sizes.value
    const count = options.count()
    const estimate = options.estimate()
    const starts = new Float64Array(count)
    for (let i = 1; i < count; i++) {
      starts[i] = starts[i - 1] + (known.get(rowKey(i - 1)) ?? estimate)
    }
    return starts
  })

  const unsubscribe = virtualizer.subscribe(() => {
    snapshot.value = virtualizer.items()
    size.value = virtualizer.size()
    rememberSizes()
  })

  function rowIndex(target: EventTarget | null): number | null {
    const row = (target as HTMLElement | null)?.closest?.<HTMLElement>(
      '[data-index]',
    )
    if (!row || !scroller.value?.contains(row)) return null
    const index = Number(row.dataset.index)
    return Number.isInteger(index) ? index : null
  }
  function onFocusin(event: FocusEvent) {
    const index = rowIndex(event.target)
    focused.value = index
    focusedKey = index === null ? undefined : rowKey(index)
  }
  /** The row with the focus can have another index when the rows change */
  function followFocus() {
    if (focused.value === null || focusedKey === undefined) return
    focused.value = indexesOf([focusedKey]).get(focusedKey) ?? null
  }
  function onFocusout(event: FocusEvent) {
    if (!scroller.value?.contains(event.relatedTarget as Node | null)) {
      focused.value = null
    }
  }

  watch(
    scroller,
    (el, _, onCleanup) => {
      if (!el) return
      const disconnect = virtualizer.connect(el, {
        findable: !!options.findable,
      })
      el.addEventListener('focusin', onFocusin)
      el.addEventListener('focusout', onFocusout)
      onCleanup(() => {
        disconnect()
        el.removeEventListener('focusin', onFocusin)
        el.removeEventListener('focusout', onFocusout)
      })
    },
    { flush: 'post' },
  )

  // The virtualizer only notifies when the rows in view change, not when
  // just the total size does: e.g. a new estimate (a density change) when the
  // rows in view were already measured at that height. Read the size again.
  function syncSize() {
    size.value = virtualizer.size()
    rememberSizes()
  }

  const changes = [options.count, options.deps ?? (() => undefined)]
  let place: ReturnType<typeof findPlace>
  let change = 0
  // Before the render: that measures rows again, which can already move them
  watch(changes, () => {
    change++
    // Until it is restored, the list is not at its place
    place ??= findPlace()
    followFocus()
  })
  watch(
    changes,
    async () => {
      virtualizer.refresh()
      syncSize()
      if (!place) return
      const current = change
      // Once the list has its new height, to be able to scroll that far
      await nextTick()
      if (!place || current !== change) return
      // A row that is measured later, and starts above the view, would move
      measureRendered()
      restorePlace(place)
      place = undefined
    },
    { flush: 'post' },
  )

  /** The row that stays at its place, by its key, and its px from the top */
  function findPlace() {
    const el = scroller.value
    const { key, placeRank } = options
    if (!el || !key || !placeRank) return undefined
    const { scrollTop, clientHeight } = el
    // Still those from before the change
    const inView = new Map(
      snapshot.value
        .filter(
          ({ start, size }) =>
            start + size > scrollTop && start < scrollTop + clientHeight,
        )
        .map((row) => [row.key, row]),
    )
    let best = { rank: 0, start: 0, key: '' }
    for (let index = 0; index < options.count(); index++) {
      const row = inView.get(key(index))
      if (!row) continue
      const rank = placeRank(index, scrollTop <= 0)
      const isFirst = rank === best.rank && row.start < best.start
      if (rank > best.rank || (rank > 0 && isFirst)) {
        best = { rank, start: row.start, key: row.key }
      }
    }
    return best.rank > 0
      ? { key: best.key, top: best.start - scrollTop }
      : undefined
  }

  function restorePlace({ key, top }: { key: string; top: number }) {
    const el = scroller.value
    const index = indexesOf([key]).get(key)
    if (!el || index === undefined) return
    cancelAnimationFrame(settleFrame)
    const findStart = () =>
      virtualizer.items().find((row) => row.key === key)?.start
    const scrollTo = (start: number) => {
      el.scrollTop = start - top
      virtualizer.refresh()
    }
    // Where the virtualizer has it, which knows more sizes than `offsets`; but
    // only of the rows that it renders
    if (findStart() === undefined) scrollTo(offsets.value[index])
    scrollTo(findStart() ?? offsets.value[index])
    syncSize()
  }

  // Rows are measured once per element and index. Vue unsets a row's ref when
  // the row unmounts, also when the rows render in a child's slot and this
  // component doesn't update: elements that left the page are swept then.
  const measured = new Map<HTMLElement, { index: number; stop: () => void }>()
  let sweeping = false
  function scheduleSweep() {
    if (sweeping) return
    sweeping = true
    void nextTick(() => {
      sweeping = false
      sweep()
    })
  }
  function measure(index: number) {
    return (ref: unknown) => {
      if (ref == null) {
        scheduleSweep()
        return
      }
      // A component's ref is its instance: measure its element
      const el = typeof ref === 'object' && '$el' in ref ? ref.$el : ref
      if (!(el instanceof HTMLElement)) return
      const current = measured.get(el)
      if (current?.index === index) return
      current?.stop()
      const unmeasure = measureLayout(el)
      const stop = virtualizer.measure(index, el)
      measured.set(el, {
        index,
        stop: () => {
          stop()
          unmeasure()
        },
      })
    }
  }
  function sweep() {
    for (const [el, { stop }] of measured) {
      if (!el.isConnected) {
        stop()
        measured.delete(el)
      }
    }
  }
  onUpdated(sweep)

  /** Skips rows past a count that shrank in the same tick: their item is gone */
  function measureRendered() {
    const count = options.count()
    for (const [el, { index }] of measured) {
      if (el.isConnected && index < count) virtualizer.measure(index, el)
    }
  }

  watch(options.estimate, () => {
    virtualizer.reset()
    sizes.value = new Map()
    // reset() forgets every measured size, and a row is measured again only
    // when it resizes: measure the rendered rows now
    measureRendered()
    syncSize()
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(settleFrame)
    unsubscribe()
    for (const { stop } of measured.values()) stop()
    measured.clear()
  })

  // Near the end of the list, rows that turn out higher than the estimate make
  // room to scroll further, which the virtualizer doesn't use: the row of a
  // jump then stays below the top. Scroll again once the rows are measured.
  let settleFrame = 0
  function settleAtStart(index: number, frames = 5) {
    settleFrame = requestAnimationFrame(() => {
      const el = scroller.value
      if (!el) return
      const row = virtualizer.items().find((item) => item.index === index)
      const room = virtualizer.size() - el.clientHeight - el.scrollTop
      if (row && row.start - el.scrollTop > 1 && room > 1) {
        virtualizer.scrollToIndex(index, { align: 'start' })
      }
      if (frames > 1) settleAtStart(index, frames - 1)
    })
  }

  // The user scrolls: leave the list there
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    useEventListener(scroller, type, () => cancelAnimationFrame(settleFrame), {
      passive: true,
    })
  }

  function scrollToIndex(
    index: number,
    {
      align = 'auto',
      behavior,
    }: { align?: VirtualAlign; behavior?: ScrollBehavior } = {},
  ) {
    cancelAnimationFrame(settleFrame)
    virtualizer.scrollToIndex(index, { align, behavior })
    if (align === 'start' && behavior !== 'smooth') settleAtStart(index)
  }

  return {
    scroller,
    /** Ref callback for the scrolling element */
    bindScroller: (el: unknown) => {
      scroller.value = el instanceof HTMLElement ? el : null
    },
    rows,
    size,
    /** Where a row starts, rendered or not: estimated until it is measured */
    offsetOf: (index: number) => offsets.value[index] ?? 0,
    measure,
    scrollToIndex,
    /** Scrolls by a number of px, for the user: it ends a jump */
    scrollBy: (top: number) => {
      cancelAnimationFrame(settleFrame)
      scroller.value?.scrollBy({ top })
    },
    refresh: () => {
      virtualizer.refresh()
      syncSize()
    },
  }
}
