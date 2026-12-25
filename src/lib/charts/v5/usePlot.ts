import {
  createPlot,
  type Plot,
  type PlotConfig,
} from '@deltares/fews-web-oc-charts'
import { useResizeObserver } from '@vueuse/core'
import {
  computed,
  markRaw,
  onBeforeUnmount,
  shallowRef,
  watch,
  type Ref,
} from 'vue'

/**
 * Keeps a plot in `element` up to date with `config`.
 *
 * The chart library throws on configurations it cannot show. An error must not
 * escape the watcher, as that would also stop other updates of the app, so it
 * is returned in `error`. A next configuration is tried again.
 *
 * `getConfig` must be a function, not a computed: Vue evaluates a computed
 * dependency while checking for changes, outside of the `try` below.
 *
 * The plot is paused while `element` has no size, e.g. next to a maximized
 * chart. The library also pauses hidden plots, but on a busy computer only
 * after it has drawn them once more. That plot without a width would leave no
 * width for the other plots it is aligned with.
 */
export function usePlot(
  element: Ref<HTMLElement | null>,
  getConfig: () => PlotConfig,
) {
  const plot = shallowRef<Plot>()
  const error = shallowRef<unknown>()
  const result = computed(() => {
    try {
      return { config: getConfig() }
    } catch (configError) {
      return { error: configError }
    }
  })

  function pauseWithoutSize() {
    if (!plot.value || !element.value) return

    if (element.value.clientWidth === 0) {
      plot.value.pause()
    } else {
      plot.value.resume()
    }
  }

  // Resize observers run before the next frame, in which the plot would draw
  let sizeObserver = useResizeObserver(element, pauseWithoutSize)

  /**
   * A plot can be created in a container that is still hidden by the previous
   * error. An observer that has not seen it hidden does not report when it is
   * shown again, but a new observer reports any size it finds.
   */
  function pauseNewPlotWithoutSize(container: HTMLElement) {
    if (container.clientWidth > 0) return

    pauseWithoutSize()
    sizeObserver.stop()
    sizeObserver = useResizeObserver(element, pauseWithoutSize)
  }

  watch(
    [element, result],
    ([container, next]) => {
      if (!container) return

      try {
        if (!next.config) throw next.error

        if (!plot.value || plot.value.element.parentElement !== container) {
          plot.value?.destroy()
          plot.value = markRaw(createPlot(container, next.config))
          pauseNewPlotWithoutSize(container)
        } else {
          plot.value.setConfig(next.config)
        }
        error.value = undefined
      } catch (plotError) {
        // A failing chart is tried again on each change, so log each error once
        if (String(plotError) !== String(error.value)) console.error(plotError)
        error.value = plotError
        plot.value?.destroy()
        plot.value = undefined
        // createPlot can fail after it has added its element
        container.replaceChildren()
      }
    },
    { flush: 'post', immediate: true },
  )

  onBeforeUnmount(() => {
    sizeObserver.stop()
    plot.value?.destroy()
    plot.value = undefined
  })

  return { plot, error }
}
