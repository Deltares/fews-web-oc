import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import {
  COLUMN_BELOW_PX,
  getColumnHeights,
  getColumnPlace,
  getScrollTop,
  isGridTooLow,
  isGridTooNarrow,
  type ColumnContent,
  type ColumnPlace,
} from '@/lib/dashboard/column'
import { isTyping, useBreakpoints } from '@/services/useBreakpoints'

type ElementRef = Readonly<Ref<HTMLElement | null>>

interface ColumnOptions {
  dashboardId: MaybeRefOrGetter<string | undefined>
  /** What the grid is about: another one is measured again */
  panels: MaybeRefOrGetter<unknown>
  /** The area of the dashboard, which does not scroll itself */
  area: ElementRef
  /** The grid or the column with the panels */
  container: ElementRef
  /**
   * A grid with the same places and without content, that is there while
   * `isMeasured`. What is around it has the height that the area has with the
   * time slider, also before that is there.
   */
  probe: ElementRef
  /** For each panel whether it can show a picture, see `GridPanel` */
  pictures: MaybeRefOrGetter<boolean[]>
  /** The style sheet with the grid is there */
  hasGrid: MaybeRefOrGetter<boolean>
  /** The style sheet did not come: a column at any width */
  hasFailed: MaybeRefOrGetter<boolean>
  /** Of the panels in the order of the configuration */
  contents: MaybeRefOrGetter<ColumnContent[]>
}

/** The bars of the browser on a phone come and go: they are 50 to 85 px high */
const BROWSER_BARS_PX = 100

/** Where the last dashboard was left, for the way back to it */
let leftAt: { dashboardId?: string; place: ColumnPlace } | undefined

/**
 * A dashboard as one column, when its own grid would make a panel too narrow,
 * or too low in a low window that is used with a finger: a phone on its side.
 * With a mouse a low window keeps the grid.
 *
 * The grid is measured in an empty copy of it. So it can be asked at any time,
 * also while the panels are in the column, and the layout can't go back and
 * forth. It is there before the first picture, and nothing is mounted twice.
 */
export function useDashboardColumn(options: ColumnOptions) {
  const { area, container, probe } = options

  const width = ref(0)
  const height = ref(0)
  function measureArea() {
    const element = area.value
    // Not laid out, so there is nothing to tell
    if (!element?.clientWidth) return
    width.value = element.clientWidth
    height.value = element.clientHeight
  }
  watch(area, measureArea, { flush: 'post' })
  useResizeObserver(area, measureArea)

  const { height: windowHeight, isLow, coarsePointer } = useBreakpoints()
  const isLowForFinger = computed(() => isLow.value && coarsePointer.value)
  const isMeasured = computed(
    () =>
      toValue(options.hasGrid) &&
      width.value > 0 &&
      (width.value < COLUMN_BELOW_PX || isLowForFinger.value),
  )
  const isTooNarrow = ref(false)
  const isTooLow = ref(false)
  /** For which window `isTooLow` was decided, or else confirmed */
  let decidedFor: { height: number; about: unknown[] } | undefined
  /**
   * Whether the layout is kept, as only the bars of the browser or the keyboard
   * have changed the height: it would go back and forth, also around the height
   * from which a window is not low.
   */
  function isHeightKept(): boolean {
    const about = [
      width.value,
      toValue(options.panels),
      toValue(options.hasGrid),
      coarsePointer.value,
    ]
    const former = decidedFor
    if (
      former &&
      about.every((value, index) => value === former.about[index])
    ) {
      const change = Math.abs(windowHeight.value - former.height)
      if (change > 0 && (change <= BROWSER_BARS_PX || isTyping())) return true
    }
    decidedFor = { height: windowHeight.value, about }
    return false
  }
  /** @param isLowAt whether the grid is too low, see `isGridTooLow` */
  function decideHeight(isLowAt: (isKept: boolean) => boolean) {
    if (!isHeightKept()) {
      isTooLow.value = isLowAt(false)
    } else if (!isTooLow.value && !isTyping() && isLowAt(true)) {
      // It stays a column when the bars go away again
      isTooLow.value = true
      decidedFor!.height = windowHeight.value
    }
  }
  /** Which panels the style sheet does not show, one for each of them */
  const hiddenPanels = ref<boolean[]>([])
  const probePanels = shallowRef<HTMLElement[]>([])
  function measureGrid() {
    // A turned phone: the new width is not told yet
    measureArea()
    if (!isMeasured.value) {
      isTooNarrow.value = false
      decideHeight(() => false)
      if (!isTooLow.value) hiddenPanels.value = []
      return
    }
    const grid = probe.value
    if (!grid?.clientWidth) return
    const boxes = probePanels.value.map((panel) =>
      panel.getBoundingClientRect(),
    )
    const canScroll = (axis: 'overflowX' | 'overflowY') =>
      [grid, grid.parentElement!].some((element) =>
        ['auto', 'scroll'].includes(getComputedStyle(element)[axis]),
      )
    // A scroll width is rounded
    const isCutOff =
      grid.scrollWidth > Math.min(grid.clientWidth, width.value) + 1
    isTooNarrow.value = isGridTooNarrow(
      width.value,
      boxes.map((box) => box.width),
      {
        width: isCutOff
          ? Math.max(grid.scrollWidth, width.value + 1)
          : width.value,
        canScroll: canScroll('overflowX'),
      },
    )
    const pictures = toValue(options.pictures)
    decideHeight(
      (isKept) =>
        isLowForFinger.value &&
        isGridTooLow(
          grid.parentElement!.clientHeight,
          boxes.map((box, index) => ({
            height: box.height,
            hasPicture: pictures[index] ?? false,
          })),
          {
            height: Math.max(grid.scrollHeight, grid.clientHeight),
            canScroll: canScroll('overflowY'),
          },
          isKept,
        ),
    )
    hiddenPanels.value = probePanels.value.map(
      (panel) => getComputedStyle(panel).display === 'none',
    )
  }
  // The size too: panels of a fixed size do not change with it
  watch(
    [
      probe,
      isMeasured,
      width,
      height,
      windowHeight,
      coarsePointer,
      () => toValue(options.panels),
    ],
    () => {
      probePanels.value = [...(probe.value?.children ?? [])] as HTMLElement[]
      measureGrid()
    },
    { flush: 'post' },
  )
  // The panels too: a rule about the height of the window moves only those
  useResizeObserver(probePanels, measureGrid)

  const isColumn = computed(
    () => toValue(options.hasFailed) || isTooNarrow.value || isTooLow.value,
  )
  const heights = computed(() =>
    getColumnHeights(
      toValue(options.contents).map((content, index) => ({
        ...content,
        isHidden: hiddenPanels.value[index],
      })),
      height.value,
    ),
  )

  // ---- The place in the column ----
  const start = (): ColumnPlace => ({ index: 0, offset: 0 })
  let place =
    leftAt?.dashboardId === toValue(options.dashboardId)
      ? (leftAt?.place ?? start())
      : start()
  leftAt = undefined
  let applied: number | undefined

  // Reports get their height when they are loaded, and all panels get another
  // one when a phone is turned: the same panel stays at the top
  watch(
    [container, isColumn, heights],
    () => {
      const element = container.value
      if (!element || !isColumn.value) return
      element.scrollTop = getScrollTop(heights.value, place)
      applied = element.scrollTop
    },
    { flush: 'post' },
  )
  useEventListener(
    container,
    'scroll',
    () => {
      const element = container.value
      if (!element || !isColumn.value) return
      // Not what was set here: it can be short of the place for now
      if (applied !== undefined && Math.abs(element.scrollTop - applied) < 1) {
        return
      }
      applied = undefined
      place = getColumnPlace(heights.value, element.scrollTop)
    },
    { passive: true },
  )
  watch(
    () => toValue(options.dashboardId),
    () => {
      place = start()
      if (container.value && isColumn.value) container.value.scrollTop = 0
    },
    { flush: 'post' },
  )
  onBeforeUnmount(() => {
    leftAt = { dashboardId: toValue(options.dashboardId), place }
  })

  return { isColumn, isMeasured, isHeightMeasured: isLowForFinger, heights }
}
