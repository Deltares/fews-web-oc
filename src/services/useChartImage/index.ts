import { systemTimeAuthority } from '@/services/system-time'
import { computed, reactive, type MaybeRefOrGetter, toValue, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { plotToPng, type Plot } from '@deltares/fews-web-oc-charts'
import { toast } from '@/components/ui/toast/toaster'
import {
  canCopyImage,
  getImageFileName,
  getImageFonts,
  getImageWidth,
  getVisibleMarkIds,
  getPlotImageLegend,
  getPlotImageText,
  type PlotImageContext,
} from '@/lib/charts/v5/plotImage'

export interface ChartImage {
  /** Whether the chart shows something that can be copied or saved */
  readonly available: boolean
  readonly canCopy: boolean
  readonly busy: 'copy' | 'save' | undefined
  /** Call straight from a click, without awaiting anything first */
  copy(): void
  save(): void
}

/** What to tell the user, for the errors they can do something about */
function getFailure(action: 'copy' | 'save', error: unknown): string {
  // The charts library throws this for a canvas the browser cannot make
  if (error instanceof RangeError) return 'charts.image.tooLarge'
  if ((error as Error | undefined)?.name === 'NotAllowedError') {
    return 'charts.image.copyNotAllowed'
  }
  return `charts.image.${action}Failed`
}

/** Copy and save of a v5 chart as a PNG image */
export function useChartImage(
  plot: MaybeRefOrGetter<Plot | undefined>,
  getContext: () => Omit<PlotImageContext, 'visibleIds' | 'now' | 'locale'>,
): ChartImage {
  const { t, locale } = useI18n()
  const busy = ref<ChartImage['busy']>()
  const available = computed(() => !!toValue(plot))

  /** The image as the chart is now, and the name of its file */
  function render(currentPlot: Plot) {
    const context = getContext()
    const now = systemTimeAuthority.now()
    const entries = currentPlot.legend.entries.get()
    const translate: Parameters<typeof getPlotImageText>[1] = (
      key,
      named,
      plural,
    ) =>
      plural === undefined ? t(key, named ?? {}) : t(key, named ?? {}, plural)
    const { title, lines, unit, runs, profileTime } = getPlotImageText(
      {
        ...context,
        visibleIds: getVisibleMarkIds(entries),
        now,
        locale: locale.value,
      },
      translate,
    )
    const options = {
      title,
      lines,
      unit,
      legend: (all: typeof entries) =>
        getPlotImageLegend(all, translate, context),
      width: getImageWidth(currentPlot.size.get().width, entries),
    }
    const style = getComputedStyle(currentPlot.element)
    const fonts = getImageFonts(
      style.getPropertyValue('--fews-chart-font-family').trim() ||
        style.fontFamily,
    )
    // Without its own font the image is still right
    const blob = plotToPng(currentPlot, { ...options, fonts }).catch(() =>
      plotToPng(currentPlot, options),
    )
    // The T0 of one run; with more it would name the file after one of them
    const t0 = runs.length === 1 ? runs[0].t0 : undefined
    const time = profileTime ?? t0 ?? context.selectedTime
    return { blob, fileName: getImageFileName(title, time) }
  }

  async function run(
    action: NonNullable<ChartImage['busy']>,
    start: (currentPlot: Plot) => Promise<void>,
  ) {
    const currentPlot = toValue(plot)
    if (!currentPlot || busy.value) return
    busy.value = action
    try {
      await start(currentPlot)
      if (action === 'copy') toast.success(t('charts.image.copied'))
    } catch (error) {
      console.error(error)
      toast.error(t(getFailure(action, error)), { duration: 10_000 })
    } finally {
      busy.value = undefined
    }
  }

  function copy() {
    // No await before the write: Safari only allows it within the click
    void run('copy', async (currentPlot) => {
      const { blob } = render(currentPlot)
      // The clipboard reports a failed drawing as a failure of its own
      let drawingError: unknown
      blob.catch((error) => (drawingError = error))
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ])
      } catch (error) {
        throw drawingError ?? error
      }
    })
  }

  function save() {
    void run('save', async (currentPlot) => {
      const { blob, fileName } = render(currentPlot)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await blob)
      link.download = fileName
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    })
  }

  return reactive({
    available,
    canCopy: canCopyImage(),
    busy,
    copy,
    save,
  })
}
