import { computed, reactive, type MaybeRefOrGetter, toValue, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { plotToPng, type Plot } from '@deltares/fews-web-oc-charts'
import { toast } from '@/components/ui/toast/toaster'
import {
  canCopyImage,
  getImageFileName,
  getImageFonts,
  getVisibleMarkIds,
  getPlotImageLegend,
  getPlotImageText,
  type PlotImageContext,
} from '@/lib/charts/v5/plotImage'

// Readable in a document, also of a chart in a narrow panel
const MIN_WIDTH = 640

export interface ChartImage {
  /** Whether the chart shows something that can be copied or saved */
  readonly available: boolean
  readonly canCopy: boolean
  readonly busy: 'copy' | 'save' | undefined
  /** Call straight from a click, without awaiting anything first */
  copy(): void
  save(): void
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
    const now = new Date()
    const entries = currentPlot.legend.entries.get()
    const { title, lines, unit, runs } = getPlotImageText(
      {
        ...context,
        visibleIds: getVisibleMarkIds(entries),
        now,
        locale: locale.value,
      },
      (key, named, plural) =>
        plural === undefined
          ? t(key, named ?? {})
          : t(key, named ?? {}, plural),
    )
    const options = {
      title,
      lines,
      unit,
      legend: getPlotImageLegend,
      width: Math.max(Math.ceil(currentPlot.size.get().width), MIN_WIDTH),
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
    const t0 = runs[0]?.t0 ?? context.profileTime ?? context.selectedTime
    return { blob, fileName: getImageFileName(title, t0) }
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
      toast.error(t(`charts.image.${action}Failed`), { duration: 10_000 })
    } finally {
      busy.value = undefined
    }
  }

  function copy() {
    // No await before the write: Safari only allows it within the click
    void run('copy', (currentPlot) => {
      const { blob } = render(currentPlot)
      return navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ])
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
