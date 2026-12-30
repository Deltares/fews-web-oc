import type {
  Plot,
  SharedPointer,
  TouchGesturesHandle,
} from '@deltares/fews-web-oc-charts'
import { useEventListener } from '@vueuse/core'
import {
  computed,
  onDeactivated,
  shallowRef,
  watch,
  type ShallowRef,
} from 'vue'
import { isEscapeUsedElsewhere } from '@/lib/dashboard/escape'

/** As a part of the visible range: much less than a pixel */
const EDGE_MARGIN = 1e-5

export interface TouchReadingOptions {
  root: () => HTMLElement | null | undefined
  /** The scale that a finger reads along, moves and zooms */
  scale: () => { id: string; axis: 'x' | 'y' }
  /** The pointer that the chart shares with others */
  pointer: () => SharedPointer | undefined
  /** Another one is another chart, for which the line means nothing */
  chartId: () => string
}

/** The reading line that a finger places in a plot, and when it goes */
export function useTouchReading(
  plot: Readonly<ShallowRef<Plot | undefined>>,
  gestures: TouchGesturesHandle,
  options: TouchReadingOptions,
) {
  /** Of the line, also when a linked chart has placed it */
  const pinned = shallowRef<number>()
  const view = shallowRef<[number, number]>()
  /** Whether a finger has placed it in this plot, not in a linked one */
  const isPlacedHere = shallowRef(false)

  watch(
    () => options.scale().axis,
    (axis) => gestures.update({ axis }),
  )
  watch(
    [plot, options.pointer, () => options.scale().id],
    ([current, pointer, scaleId], _previous, onCleanup) => {
      pinned.value = undefined
      view.value = undefined
      isPlacedHere.value = false
      if (!current || !pointer) return

      const controller = new AbortController()
      const { signal } = controller
      onCleanup(() => controller.abort())

      const updateView = () => {
        const domain = current.scales[scaleId]?.scale.domain.get().map(Number)
        view.value = domain && [Math.min(...domain), Math.max(...domain)]
      }
      updateView()
      current.on('domainchange', updateView, { signal })
      current.subscribe(
        current.pointer,
        (own) => (isPlacedHere.value = own.pinned),
        { signal, immediate: true },
      )
      // Not the pointer of the plot, which a linked chart does not have
      current.subscribe(
        pointer.state,
        ({ pinned: isPinned, values }) => {
          const scale = current.scales[scaleId]?.scale
          const entry = values.find((candidate) => candidate.scale === scale)
          pinned.value =
            isPinned && typeof entry?.value === 'number'
              ? entry.value
              : undefined
        },
        { signal, immediate: true },
      )
    },
    { immediate: true },
  )

  /**
   * The place of the line; undefined while it is out of view, as nobody can see
   * then what a value would be of
   */
  const position = computed(() => {
    const value = pinned.value
    if (value === undefined || !view.value) return undefined
    const [start, end] = view.value
    // At the edge a position in pixels is a rounding error outside
    const margin = (end - start) * EDGE_MARGIN
    return value >= start - margin && value <= end + margin ? value : undefined
  })

  const clear = () => gestures.setValue(undefined)
  watch(plot, (_current, previous) => {
    if (previous) clear()
  })
  watch(options.chartId, clear)
  // The charts of a display that is left are kept, with the line they share
  onDeactivated(clear)

  // Before those that show all charts or panels again: one thing at a time
  useEventListener(
    document,
    'keydown',
    (event) => {
      if (pinned.value === undefined || isEscapeUsedElsewhere(event)) return
      if (!options.root()?.checkVisibility()) return
      event.preventDefault()
      clear()
    },
    { capture: true },
  )

  return { position, view, isPlacedHere }
}
