import type { Plot } from '@deltares/fews-web-oc-charts'
import { useMutationObserver } from '@vueuse/core'
import { bisector } from 'd3'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type ShallowRef,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { isValue } from '@/lib/charts/dataFromResources'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { getDrawnBars, type BarRows } from './barRows'
import { getResources } from './chartMarks'
import { END_LABEL_SIZE, type Box } from './endLabels'
import { formatNumber } from './formatNumber'
import {
  getHighestAhead,
  type HighestAhead,
  type HighestAheadOptions,
} from './highestAhead'
import {
  placeHighest,
  ROOM_ABOVE,
  toSegments,
  type HighestPlace,
  type HighestPoint,
  type Segment,
} from './highestLabels'
import { createLegendLookup } from './levelReport'
import { getYScaleId, getYScales } from './yScales'

export interface HighestLabelsOptions {
  /** Undefined when there are no labels, as in a large plot */
  source: () => HighestAheadOptions | undefined
  /** The times of T0 */
  marks: () => number[]
  /** What lies on the plot */
  covers: () => (Element | null | undefined)[]
}

/** A highest value with its text, in pixels of the plot */
export interface HighestLabel extends HighestPlace {
  text: string
  x: number
  y: number
}

/** In a lower plot the text would hide what it is about */
const LEAST_HEIGHT = 120
/** After the last step of a gesture that moves or zooms */
const PAUSE = 150
const USER_SOURCES = new Set(['zoom', 'wheel', 'pan', 'brush'])
export const FONT_WEIGHT = 600

/** Lines that come and go with a pointer */
const POINTER_LAYERS = '[data-layer="crosshair"], [data-layer="highlight"]'

const canvas = document.createElement('canvas').getContext('2d')

/** The place of an element in pixels of the plot */
function getBox(element: Element, outer: DOMRect): Box {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x - outer.x, y: y - outer.y, width, height }
}

/**
 * The labels of the highest values from now on, where the plot has room for
 * them. They lie over the plot and are no part of it, so they take no room and
 * change no axis.
 */
export function useHighestLabels(
  plot: Readonly<ShallowRef<Plot | undefined>>,
  options: HighestLabelsOptions,
) {
  const { t } = useI18n()
  const { d } = useDisplayDateFormat()
  const labels = shallowRef<HighestLabel[]>([])

  function getText({ kind, value, digits, time }: HighestAhead) {
    return t(`charts.highestAhead.${kind}`, {
      value: formatNumber(value, digits),
      time: d(time, 'shortDateTime'),
    })
  }

  /** While a finger or a wheel moves the plot nothing jumps along with it */
  const isMoving = ref(false)
  /** The last ones stay known without labels, as they are asked once */
  const found = computed<{ isShown: boolean; highest: HighestAhead[] }>(
    (before) => {
      const highest = before?.highest ?? []
      if (isMoving.value) return { isShown: false, highest }
      const source = options.source()
      return source
        ? { isShown: true, highest: getHighestAhead(source, highest) }
        : { isShown: false, highest }
    },
  )
  const highest = computed(() =>
    found.value.isShown
      ? found.value.highest
          .filter((one) => one.isShown)
          .map((one) => ({ ...one, text: getText(one) }))
      : [],
  )

  /** Where a text can be: only what is drawn there can be in its way */
  function getReach(current: Plot, points: { x: number; width: number }[]) {
    const { plot: area } = current.regions.get()
    const [start, end] = current.scales.x.scale.domain.get().map(Number)
    const toTime = (x: number) =>
      start + ((x - area.x) / area.width) * (end - start)
    return [
      toTime(Math.min(...points.map(({ x, width }) => x - getReachOf(width)))),
      toTime(Math.max(...points.map(({ x, width }) => x + getReachOf(width)))),
    ]
  }

  /** All that is drawn from the values of the series, from a time to a time */
  function getDrawn(
    current: Plot,
    { config, resources, legendItems }: HighestAheadOptions,
    [from, until]: number[],
  ): Drawn {
    const yScales = getYScales(config.yAxis)
    const findLegendItem = createLegendLookup(legendItems, config)
    const lines = new Map<string, Segment[]>()
    const bars: Box[] = []
    const drawnBars = getDrawnBars(config, resources)
    for (const [index, item] of config.series.entries()) {
      if (item.visibleInPlot === false || item.type === 'dummy') continue
      if (findLegendItem(item)?.hidden) continue
      const scale = current.scales[getYScaleId(item, yScales)]
      if (!scale) continue
      const project = (time: number, value: number) => ({
        x: current.scales.x.project(time),
        y: scale.project(value),
      })
      const rows = drawnBars.get(item)
      if (rows) {
        bars.push(...getBarBoxes(rows, project))
        continue
      }
      lines.set(
        `${index}:${item.id}`,
        getAllData(item, resources).flatMap((data) =>
          toSegments(
            sliceAround(data, from, until).map((event) =>
              isValue(event) ? project(Number(event.x), event.y) : undefined,
            ),
          ),
        ),
      )
    }
    return { lines, bars }
  }

  let known: { key: unknown[]; drawn: Drawn } | undefined

  /** The same as before while the values and the axes are */
  function getKnownDrawn(
    current: Plot,
    source: HighestAheadOptions,
    reach: number[],
  ): Drawn {
    const key = [
      current,
      source.config,
      source.resources,
      JSON.stringify([
        current.regions.get().plot,
        Object.values(current.scales).map(({ scale }) =>
          scale.domain.get().map(Number),
        ),
        source.legendItems.map(({ id, hidden }) => [id, hidden]),
        reach,
      ]),
    ]
    if (!known?.key.every((part, index) => part === key[index]))
      known = { key, drawn: getDrawn(current, source, reach) }
    return known.drawn
  }

  function getPlaces(current: Plot, source: HighestAheadOptions) {
    const { plot: area } = current.regions.get()
    if (area.height < LEAST_HEIGHT || area.width === 0) return []
    const { family } = current.theme.get().fonts.timeLabel
    if (canvas) canvas.font = `${FONT_WEIGHT} ${END_LABEL_SIZE}px ${family}`
    const inView = highest.value
      .map((one) => ({
        id: one.id,
        x: current.scales.x.project(one.time),
        y: current.scales[one.yScale].project(one.value),
        width: Math.ceil(canvas?.measureText(one.text).width ?? Infinity),
      }))
      // It is that of the whole period: elsewhere there is no other one to name
      .filter((point) => isInArea(point, area))
    if (inView.length === 0) return []
    const reach = getReach(current, inView)
    const { lines, bars } = getKnownDrawn(current, source, reach)
    const points = inView.map((point): HighestPoint => ({
      ...point,
      line: lines.get(point.id) ?? [],
    }))
    const ownIds = new Set(points.map(({ id }) => id))

    const outer = current.element.getBoundingClientRect()
    const getBoxes = (selector: string) =>
      [...current.element.querySelectorAll(selector)]
        .map((element) => getBox(element, outer))
        .filter(({ width }) => width > 0)
    const times = [...options.marks(), source.now].map((time) => ({
      x: current.scales.x.project(time) - 1,
      width: 2,
      y: area.y,
      height: area.height,
    }))
    // The row above the plot has the titles of the axes, T0 and now
    const above = Math.min(area.y, ROOM_ABOVE)
    const places = placeHighest(points, {
      area: {
        x: area.x,
        y: area.y - above,
        // Also over the margin at the right, where only a right axis has texts
        width: current.size.get().width - area.x,
        height: area.height + above,
      },
      obstacles: [
        ...getBoxes('text'),
        ...bars,
        ...options
          .covers()
          .flatMap((element) => (element ? [getBox(element, outer)] : [])),
      ],
      rules: [...getBoxes('[data-mark="rule"]'), ...times],
      lines: [...lines].flatMap(([id, own]) => (ownIds.has(id) ? [] : own)),
      previous: labels.value,
    })
    return places.map((place): HighestLabel => {
      const { x, y } = points.find(({ id }) => id === place.id)!
      const { text } = highest.value.find(({ id }) => id === place.id)!
      return { ...place, x, y, text }
    })
  }

  let timer: ReturnType<typeof setTimeout> | undefined

  function update() {
    const current = plot.value
    const source = options.source()
    const isShown =
      current &&
      !current.destroyed &&
      !isMoving.value &&
      source &&
      highest.value.length > 0
    const next = isShown ? getPlaces(current, source) : []
    if (JSON.stringify(next) !== JSON.stringify(labels.value)) {
      labels.value = next
    }
  }

  function pause() {
    isMoving.value = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      isMoving.value = false
      update()
    }, PAUSE)
  }
  onScopeDispose(() => clearTimeout(timer))

  watch(
    plot,
    (current, _previous, onCleanup) => {
      labels.value = []
      if (!current) return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      const { signal } = controller
      current.on(
        'domainchange',
        ({ source }) => {
          if (USER_SOURCES.has(source)) pause()
        },
        { signal },
      )
    },
    { immediate: true },
  )
  // What the plot has drawn, before the browser paints it
  useMutationObserver(
    computed(() =>
      highest.value.length > 0
        ? (plot.value?.element as unknown as HTMLElement | undefined)
        : undefined,
    ),
    (mutations) => {
      const isOther = mutations.some(
        ({ target }) => !(target as Element).closest(POINTER_LAYERS),
      )
      if (isOther) update()
    },
    { childList: true, subtree: true, attributes: true },
  )
  watch([highest, options.marks, options.covers], update, { flush: 'post' })

  return { labels }
}

const getAllData = (item: ChartSeries, resources: Record<string, Series>) =>
  item.dataResources.flatMap((key) =>
    getResources(key, resources).flatMap(({ data }) => (data ? [data] : [])),
  )

interface Drawn {
  /** By series */
  lines: Map<string, Segment[]>
  bars: Box[]
}

/** From a value to the far end of its text, with some room */
const getReachOf = (width: number) => width + 3 * END_LABEL_SIZE

/** Half a pixel, as a value at the edge can be just out of it */
const isInArea = ({ x, y }: { x: number; y: number }, area: Box) =>
  x >= area.x - 0.5 &&
  x <= area.x + area.width + 0.5 &&
  y >= area.y - 0.5 &&
  y <= area.y + area.height + 0.5

const { left, right } = bisector<SeriesData, number>(({ x }) => Number(x))

/** Also the values just before and after, to which its lines go */
const sliceAround = (data: SeriesData[], from: number, until: number) =>
  data.slice(Math.max(0, left(data, from) - 1), right(data, until) + 1)

/** From zero to the value, in the time step that ends at its time */
function getBarBoxes(
  { x, start, y }: BarRows,
  project: (time: number, value: number) => { x: number; y: number },
): Box[] {
  return y.flatMap((value, row) => {
    if (!Number.isFinite(value) || value === 0) return []
    const from = project(start[row], 0)
    const to = project(x[row], value)
    return [
      {
        x: Math.min(from.x, to.x),
        y: Math.min(from.y, to.y),
        width: Math.abs(to.x - from.x),
        height: Math.abs(to.y - from.y),
      },
    ]
  })
}
