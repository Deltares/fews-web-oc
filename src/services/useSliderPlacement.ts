import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  type StyleValue,
} from 'vue'
import { useEventListener } from '@vueuse/core'
import {
  nearestReach,
  placeSlider,
  type SliderObstacle,
  type SliderPlacement,
} from '@/lib/legend/sliderPlacement'

const LEGEND = '.map-legend__plate'
/** What is on a map and may not be covered by the elevation slider */
const OBSTACLES: [string, SliderObstacle['rank']][] = [
  // The header of the pane, the buttons and the time slider
  ['.spatial-map-header', 3],
  ['.maplibregl-ctrl-top-right > *', 3],
  ['.maplibregl-ctrl-top-left > *', 3],
  ['.mapcomponent__controls-container > *', 3],
  ['.spatial-display__slider', 3],
  // The legend with the value at a point, and what the map says at its top
  [LEGEND, 2],
  ['.map-status-line__stack > *', 2],
  // The scale bar and the coordinates
  ['.maplibregl-ctrl-bottom-right > *', 1],
  ['.maplibregl-ctrl-bottom-left > *', 1],
]
/** Kept for the status of the map, which comes and goes while it loads */
const STATUS_HEIGHT = 48

/**
 * Keeps the elevation slider free of all else on its map, see `placeSlider`.
 *
 * @param slider the element of the slider, a child of the map
 * @param base an element on the map whose top is where the bottom of the slider
 * is when nothing is in its way
 */
export function useSliderPlacement(
  slider: () => HTMLElement | undefined,
  base: () => HTMLElement | null | undefined,
) {
  const placement = shallowRef<SliderPlacement>()
  /**
   * How far the slider with its value has to come from the side of the map, if
   * there were no legend. The legend goes by this: by where the slider is now,
   * the two would depend on the size that the map had before
   */
  const reach = ref<number>()
  const isHeld = ref(false)
  let frame = 0
  let valueReach = 0
  let observed = new Set<Element>()

  const resizes = new ResizeObserver(schedule)
  // Controls come and go, and move without a change of their size
  const mutations = new MutationObserver(schedule)

  function schedule(): void {
    frame ||= requestAnimationFrame(measure)
  }

  function measure(): void {
    frame = 0
    const element = slider()
    const map = element?.offsetParent as HTMLElement | null | undefined
    const baseElement = base()
    // Not while the slider is dragged, or it moves below the pointer
    if (!element || !map || !baseElement || isHeld.value) return
    const mapBox = map.getBoundingClientRect()
    if (!mapBox.height) return

    const elements = new Set<Element>([map])
    const obstacles: SliderObstacle[] = []
    const legends = new Set<SliderObstacle>()
    const add = (box: DOMRect, rank: SliderObstacle['rank']) =>
      obstacles.push({
        left: box.left - mapBox.left,
        right: box.right - mapBox.left,
        top: box.top - mapBox.top,
        bottom: box.bottom - mapBox.top,
        rank,
      })
    for (const [selector, rank] of OBSTACLES) {
      for (const obstacle of map.querySelectorAll(selector)) {
        elements.add(obstacle)
        const box = obstacle.getBoundingClientRect()
        const isShown = obstacle.checkVisibility({ visibilityProperty: true })
        if (!box.width || !box.height || !isShown) continue
        add(box, rank)
        if (selector === LEGEND) legends.add(obstacles.at(-1)!)
      }
    }
    const status = map.querySelector('.map-status-line')
    if (status) {
      const { left, width, top } = status.getBoundingClientRect()
      add(new DOMRect(left, top, width, STATUS_HEIGHT), 1)
    }
    observe(elements)

    const box = element.getBoundingClientRect()
    const value = element.querySelector('.elevation-slider__tooltip')
    // With the value closed: its input is wider and must not move the slider
    if (value?.querySelector('.elevation-slider__edit-button')) {
      valueReach = box.right - value.getBoundingClientRect().left
    }
    const size = { width: mapBox.width, height: mapBox.height }
    const width = Math.max(box.width, valueReach)
    const next = placeSlider(
      size,
      obstacles,
      width,
      mapBox.height - baseElement.offsetTop,
    )
    reach.value = nearestReach(
      size,
      obstacles.filter((obstacle) => !legends.has(obstacle)),
      width,
    )
    const former = placement.value
    if (
      former?.right !== next.right ||
      former.bottom !== next.bottom ||
      former.track !== next.track
    ) {
      placement.value = next
    }
  }

  function observe(elements: Set<Element>): void {
    for (const element of observed) {
      if (!elements.has(element)) resizes.unobserve(element)
    }
    for (const element of elements) {
      if (!observed.has(element)) resizes.observe(element)
    }
    observed = elements
  }

  function disconnect(): void {
    resizes.disconnect()
    mutations.disconnect()
    observed = new Set()
    cancelAnimationFrame(frame)
    frame = 0
  }

  watch(
    [slider, base],
    ([element]) => {
      disconnect()
      placement.value = undefined
      const map = element?.parentElement
      if (!element || !map) return
      resizes.observe(element)
      mutations.observe(map, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style'],
      })
      schedule()
    },
    { flush: 'post' },
  )
  onBeforeUnmount(disconnect)

  useEventListener(slider, 'pointerdown', () => (isHeld.value = true))
  useEventListener(window, ['pointerup', 'pointercancel'], () => {
    if (!isHeld.value) return
    isHeld.value = false
    schedule()
  })

  const style = computed<StyleValue>(() =>
    placement.value
      ? {
          right: `${placement.value.right}px`,
          bottom: `${placement.value.bottom}px`,
          '--elevation-slider-height': `${placement.value.track}px`,
        }
      : undefined,
  )

  return { placement, reach, style }
}
