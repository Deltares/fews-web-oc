import {
  createPlot,
  type Plot,
  type PlotConfig,
} from '@deltares/fews-web-oc-charts'
import {
  computed,
  markRaw,
  onBeforeUnmount,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue'

/**
 * Keeps a plot in `element` up to date with `config`.
 *
 * The chart library throws on configurations it cannot show. An error must not
 * escape the watcher, as that would also stop other updates of the app, so it
 * is returned in `error`. A next configuration is tried again.
 */
export function usePlot(
  element: Ref<HTMLElement | null>,
  config: ComputedRef<PlotConfig>,
) {
  const plot = shallowRef<Plot>()
  const error = shallowRef<unknown>()
  const result = computed(() => {
    try {
      return { config: config.value }
    } catch (configError) {
      return { error: configError }
    }
  })

  watch(
    [element, result],
    ([container, next]) => {
      if (!container) return

      try {
        if (!next.config) throw next.error

        if (!plot.value || plot.value.element.parentElement !== container) {
          plot.value?.destroy()
          plot.value = markRaw(createPlot(container, next.config))
        } else {
          plot.value.setConfig(next.config)
        }
        error.value = undefined
      } catch (plotError) {
        console.error(plotError)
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
    plot.value?.destroy()
    plot.value = undefined
  })

  return { plot, error }
}
