import type { Plot } from '@deltares/fews-web-oc-charts'
import { useMutationObserver } from '@vueuse/core'
import {
  computed,
  onScopeDispose,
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
import {
  getHighestAhead,
  type HighestAhead,
  type HighestAheadOptions,
} from './highestAhead'
import {
  placeHighest,
  ROOM_ABOVE,
  type HighestPlace,
  type HighestPoint,
  type Segment,
} from './highestLabels'
import { createLegendLookup } from './levelReport'
import { useNumberFormat } from './useNowValues'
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
  const formatNumber = useNumberFormat()
  const labels = shallowRef<HighestLabel[]>([])

  function getText({ kind, value, digits, time }: HighestAhead) {
    return t(`charts.highestAhead.${kind}`, {
      value: formatNumber(value, digits),
      time: d(time, 'shortDateTime'),
    })
  }

  const highest = computed(() => {
    const source = options.source()
    return source
      ? getHighestAhead(source).map((one) => ({ ...one, text: getText(one) }))
      : []
  })

  /** The lines of a series, also from and to a value just out of view */
  function getSegments(
    data: SeriesData[],
    project: (event: SeriesData & { y: number }) => { x: number; y: number },
    { x: left, width }: Box,
  ): Segment[] {
    return data.flatMap((event, index): Segment[] => {
      const previous = data[index - 1]
      if (!previous || !isValue(event) || !isValue(previous)) return []
      const segment: Segment = [project(previous), project(event)]
      const isInView = segment[1].x >= left && segment[0].x <= left + width
      return isInView ? [segment] : []
    })
  }

  /** All that is drawn from the values of the series */
  function getDrawn(
    current: Plot,
    { config, resources, legendItems }: HighestAheadOptions,
  ) {
    const { plot: area } = current.regions.get()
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
          getSegments(data, ({ x, y }) => project(Number(x), y), area),
        ),
      )
    }
    return { lines, bars }
  }

  function getPlaces(current: Plot, source: HighestAheadOptions) {
    const { plot: area } = current.regions.get()
    if (area.height < LEAST_HEIGHT || area.width === 0) return []
    const { family } = current.theme.get().fonts.timeLabel
    if (canvas) canvas.font = `${FONT_WEIGHT} ${END_LABEL_SIZE}px ${family}`
    const { lines, bars } = getDrawn(current, source)
    const points = highest.value.map((one): HighestPoint => ({
      id: one.id,
      x: current.scales.x.project(one.time),
      y: current.scales[one.yScale].project(one.value),
      width: Math.ceil(canvas?.measureText(one.text).width ?? Infinity),
      line: lines.get(one.id) ?? [],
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

  let isMoving = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function update() {
    const current = plot.value
    const source = options.source()
    const isShown =
      current && !current.destroyed && source && highest.value.length > 0
    const next = isShown && !isMoving ? getPlaces(current, source) : []
    if (JSON.stringify(next) !== JSON.stringify(labels.value)) {
      labels.value = next
    }
  }

  /** While a finger or a wheel moves the plot nothing jumps along with it */
  function pause() {
    isMoving = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      isMoving = false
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
