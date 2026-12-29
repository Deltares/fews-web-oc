import type { Plot, TimeMarker } from '@deltares/fews-web-oc-charts'
import {
  onScopeDispose,
  shallowRef,
  watch,
  type ShallowRef,
  type WatchSource,
} from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  END_LABEL_SIZE,
  getLineEnds,
  getFreeTop,
  getPlotLines,
  placeEndLabels,
  type Box,
  type EndLabel,
  type UprightLabel,
} from './endLabels'
import { placeRunMarkLabels, UPRIGHT_ROOM } from './runMarkLabels'
import { LABEL_SCALE } from './toPlotConfig'

export interface RunLabelOptions {
  config: () => ChartConfig
  series: () => Record<string, Series>
  marks: () => readonly ChartRunMark[]
  /** The places in the chart of the series that are hidden in the legend */
  hiddenSeries: () => ReadonlySet<number>
  now: () => { time: number; text: string } | undefined
  /** What lies on the plot */
  covers: () => (Element | null | undefined)[]
  /** Changes with the levels that are shown, as their names lie on the plot too */
  levels: () => unknown
  enabled: () => boolean
}

/** A label along its line, and its place in pixels */
interface UprightBox {
  label: UprightLabel
  box: Box
}

/** Between two changes of a gesture; the labels follow their line by then */
const GESTURE_PAUSE = 80

const toMarkers = (marks: readonly ChartRunMark[]): TimeMarker[] =>
  marks.map(({ id, time, label }) => ({ id, time: time.getTime(), label }))

const canvas = document.createElement('canvas').getContext('2d')

/** About the width of a text where there is no canvas */
function measureText(text: string, font: string) {
  if (!canvas) return text.length * END_LABEL_SIZE * 0.6
  canvas.font = font
  return Math.ceil(canvas.measureText(text).width)
}

/**
 * The numbers of the runs in a plot: at the end of their lines and at their T0.
 * Where they have room depends on the plot as it is drawn, so they come after
 * it, and only change when they get another place.
 */
export function useRunLabels(
  plot: Readonly<ShallowRef<Plot | undefined>>,
  options: RunLabelOptions,
) {
  const endLabels = shallowRef<EndLabel[]>([])
  const uprightLabels = shallowRef<UprightLabel[]>([])
  const markers = shallowRef<TimeMarker[]>(toMarkers(options.marks()))

  function setWhenOther<T>(target: ShallowRef<T>, next: T) {
    const isOther = JSON.stringify(target.value) !== JSON.stringify(next)
    if (isOther) target.value = next
    return isOther
  }

  /** The place of an element in the plot, in pixels of the plot */
  function getBox(element: Element, current: Plot) {
    const outer = current.element.getBoundingClientRect()
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x: x - outer.x, y: y - outer.y, width, height }
  }

  const getCovers = (current: Plot) =>
    options
      .covers()
      .flatMap((element) => (element ? [getBox(element, current)] : []))
  const getBoxes = (selector: string, current: Plot) =>
    [...current.element.querySelectorAll(selector)]
      .map((element) => getBox(element, current))
      .filter(({ width }) => width > 0)
  const getLevelNames = (current: Plot) =>
    getBoxes('[data-rule-label]', current)
  const getLevelLines = (current: Plot) =>
    getBoxes('[data-mark="rule"]', current)

  function placeMarks(current: Plot, [start, end]: [number, number]) {
    const marks = options.marks()
    const inView = marks.filter(
      ({ time }) => time.getTime() >= start && time.getTime() <= end,
    )
    if (inView.length < 2) return { markers: toMarkers(marks), upright: [] }

    const { family, size, weight } = current.theme.get().fonts.timeLabel
    const measure = (text: string) =>
      measureText(text, `${weight} ${size}px ${family}`)
    const project = (time: number) => current.scales.x.project(time)
    const { plot: area } = current.regions.get()
    const axisTexts = current.element.querySelectorAll(
      ':scope > text, :scope > [data-layer="axes"] text',
    )
    const taken = [...axisTexts]
      .map((element) => getBox(element, current))
      // In the row above the plot
      .filter(({ y, height }) => y + height > area.y - size && y < area.y - 2)
      .map(({ x, width }) => ({ from: x, to: x + width }))
    const now = options.now()
    const isNowShown = now && now.time >= start && now.time <= end
    if (isNowShown) {
      const line = project(now.time)
      const room = measure(now.text) + 8
      // As the library: at its right, unless a line of a run is in the way
      const isLeft = inView.some(({ time }) => {
        const x = project(time.getTime())
        return x > line && x < line + room
      })
      taken.push(
        { from: line - (isLeft ? room : 0), to: line },
        { from: line, to: line + (isLeft ? 0 : room) },
      )
    }
    const placed = placeRunMarkLabels(
      inView.map((mark) => ({ ...mark, x: project(mark.time.getTime()) })),
      {
        measure,
        width: current.size.get().width,
        plot: { from: area.x, to: area.x + area.width },
        taken,
        now: isNowShown ? project(now.time) : undefined,
      },
    )
    const covers = [...getCovers(current), ...getLevelNames(current)]
    return {
      markers: toMarkers(placed.marks),
      upright: placed.upright.map((label) => {
        const x = project(label.time.getTime())
        const box = {
          x: label.side === 'right' ? x : x - UPRIGHT_ROOM,
          width: UPRIGHT_ROOM,
          height: measure(label.text) + 8,
        }
        const top = getFreeTop(box, covers, area)
        // A zoom of the values does not move this scale
        const scale = current.scales[LABEL_SCALE]
        const height = scale
          ? Number(scale.invert(top))
          : 1 - (top - area.y) / area.height
        return {
          box: { ...box, y: top },
          label: {
            ...label,
            time: label.time.getTime(),
            height: Number(height.toFixed(4)),
            color: current.theme.get().foreground,
          },
        }
      }),
    }
  }

  /** The lines at T0 and now, and the labels along those */
  function getMarkBoxes(current: Plot, upright: UprightBox[]): Box[] {
    const { plot: area } = current.regions.get()
    const now = options.now()
    const times = options.marks().map(({ time }) => time.getTime())
    const lines = [...times, ...(now ? [now.time] : [])].map((time) => ({
      x: current.scales.x.project(time) - 1,
      width: 2,
      y: area.y,
      height: area.height,
    }))
    return [...lines, ...upright.map(({ box }) => box)]
  }

  /** Only a zoom or another size since the last time, so no number has to jump */
  let isSameContent = false

  function getEndLabels(
    current: Plot,
    view: [number, number],
    upright: UprightBox[],
  ) {
    const plotLines = getPlotLines(
      options.config(),
      options.series(),
      view,
      (_item, index) => options.hiddenSeries().has(index),
    )
    const ends = getLineEnds(plotLines)
    if (ends.length === 0) return []
    const { family } = current.theme.get().fonts.timeLabel
    return placeEndLabels(ends, {
      plot: current.regions.get().plot,
      measure: (text) => measureText(text, `700 ${END_LABEL_SIZE}px ${family}`),
      project: ({ time, value }, yScale) => ({
        x: current.scales.x.project(time),
        y: current.scales[yScale].project(value),
      }),
      obstacles: [
        ...getCovers(current),
        ...getLevelNames(current),
        ...getLevelLines(current),
        ...getMarkBoxes(current, upright),
      ],
      plotLines,
      previous: isSameContent ? endLabels.value : [],
    })
  }

  function update() {
    const current = plot.value
    if (!current || current.destroyed || !options.enabled()) {
      setWhenOther(endLabels, [])
      setWhenOther(uprightLabels, [])
      setWhenOther(markers, toMarkers(options.marks()))
      return
    }
    // Not laid out, e.g. next to a maximized chart
    if (current.regions.get().plot.width === 0) return
    const [start, end] = current.scales.x.scale.domain.get().map(Number)
    const placed = placeMarks(current, [start, end])
    const upright = placed.upright.map(({ label }) => label)
    setWhenOther(uprightLabels, upright)
    const labels = getEndLabels(current, [start, end], placed.upright)
    setWhenOther(endLabels, labels)
    isSameContent = true
    // The names of the levels make way for the labels of T0
    if (setWhenOther(markers, placed.markers)) schedule(GESTURE_PAUSE)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  function schedule(delay = 0) {
    clearTimeout(timer)
    timer = setTimeout(update, delay)
  }
  onScopeDispose(() => clearTimeout(timer))

  watch(
    plot,
    (current, _previous, onCleanup) => {
      schedule()
      if (!current) return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      const { signal } = controller
      current.on('domainchange', () => schedule(GESTURE_PAUSE), { signal })
      current.subscribe(current.regions, () => schedule(), { signal })
    },
    { immediate: true },
  )
  watch(
    [
      options.config,
      options.series,
      options.marks,
      options.hiddenSeries,
      () => JSON.stringify(options.now()),
      options.covers,
      options.levels,
      options.enabled,
    ] satisfies WatchSource[],
    // Not before the plot has the new values
    () => {
      isSameContent = false
      schedule()
    },
    { flush: 'post' },
  )

  return { endLabels, uprightLabels, markers }
}
