import { effect, onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useRunDates } from '@/services/useRunStyles'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { getChartInWords } from './chartInWords'
import { getChartSummary, type ChartSummaryOptions } from './chartSummary'
import { formatHours } from './formatHours'

export interface ChartInWordsOptions extends Omit<ChartSummaryOptions, 'runs'> {
  /** The values of the chart are in the table too */
  hasTable?: boolean
}

/** After the last change, so not for each step of a zoom */
const PAUSE = 200
/** The next chart is ready before a screen reader gets there */
const MARGIN = '100% 0px'

/** Whether an element is in view, or less than one screen from it */
function useIsNear(element: Readonly<ShallowRef<HTMLElement | null>>) {
  const isNear = shallowRef(false)
  watch(
    element,
    (current, _previous, onCleanup) => {
      isNear.value = false
      if (!current) return
      const observer = new IntersectionObserver(
        (entries) => (isNear.value = entries.at(-1)!.isIntersecting),
        // The second one for a chart in a list that scrolls
        { rootMargin: MARGIN, scrollMargin: MARGIN },
      )
      observer.observe(current)
      onCleanup(() => observer.disconnect())
    },
    { immediate: true, flush: 'post' },
  )
  return isNear
}

/**
 * The text of a chart for a screen reader. It is only made for a chart that is in
 * view or close to it, and only again after a change of what it is made of: the
 * selected time is not one of these.
 *
 * `getOptions` gives undefined for a chart that is not put in words.
 */
export function useChartInWords(
  element: Readonly<ShallowRef<HTMLElement | null>>,
  getOptions: () => ChartInWordsOptions | undefined,
  getRuns: () => readonly DisplayRun[],
): Readonly<ShallowRef<string>> {
  const { t, n } = useI18n()
  const { d } = useDisplayDateFormat()
  const formatT0 = useRunDates(getRuns)
  const isNear = useIsNear(element)
  const text = shallowRef('')

  function getText(): string {
    // A text that is not kept up to date would be wrong
    if (!isNear.value) return ''
    const options = getOptions()
    if (!options) return ''
    const summary = getChartSummary({ ...options, runs: getRuns() })
    return getChartInWords(summary, {
      t,
      formatTime: (time, hasYear) =>
        d(time, hasYear ? 'dateTime' : 'shortDateTime'),
      formatT0,
      formatDuration: (duration) => formatHours(duration, n),
      tableView: options.hasTable ? t('charts.displayType.table') : undefined,
    })
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  // Not a computed, which the page would work out again for each change
  const update = effect(() => (text.value = getText()), {
    scheduler: () => {
      clearTimeout(timer)
      timer = setTimeout(update, PAUSE)
    },
  })
  onScopeDispose(() => clearTimeout(timer))

  return text
}
