import type {
  Plot,
  ScaleHandle,
  ZoomHandle,
} from '@deltares/fews-web-oc-charts'
import { useEventListener } from '@vueuse/core'
import { computed, shallowRef, watch, type Ref, type ShallowRef } from 'vue'

export interface TouchZoomOptions {
  /**
   * The scales that a finger has zoomed or moved, of all charts of a group: the
   * charts that share a scale are zoomed together, also a later one
   */
  touched: Set<ScaleHandle>
  /** Names of scales that are zoomed by the application */
  otherZoomed: () => string[]
}

/** Which scales of a plot are zoomed, and whether a finger has done that */
export function useTouchZoom(
  container: Readonly<Ref<HTMLElement | null>>,
  plot: Readonly<ShallowRef<Plot | undefined>>,
  zoom: ZoomHandle,
  { touched, otherZoomed }: TouchZoomOptions,
) {
  const zoomedScales = shallowRef<readonly string[]>([])
  /** Whether the last press on the plot was that of a finger */
  let isTouched = false
  useEventListener(container, 'pointerdown', ({ pointerType }) => {
    isTouched = pointerType === 'touch'
  })

  watch(
    plot,
    (current, _previous, onCleanup) => {
      zoomedScales.value = []
      if (!current) return
      const controller = new AbortController()
      const { signal } = controller
      onCleanup(() => controller.abort())
      current.subscribe(
        zoom.state,
        (state) => (zoomedScales.value = state.zoomedScales),
        { signal, immediate: true },
      )
      current.on(
        'domainchange',
        ({ scale, source }) => {
          const handle = current.scales[scale]?.scale
          if (handle && isTouched && (source === 'pan' || source === 'zoom')) {
            touched.add(handle)
          }
        },
        { signal },
      )
    },
    { immediate: true },
  )

  const allZoomed = computed(() => [...zoomedScales.value, ...otherZoomed()])
  const getHandle = (name: string) => plot.value?.scales[name]?.scale

  // Until the zoom is reset, by whatever does that
  watch(
    allZoomed,
    (names) => {
      for (const name of Object.keys(plot.value?.scales ?? {})) {
        const handle = getHandle(name)
        if (handle && !names.includes(name)) touched.delete(handle)
      }
    },
    { flush: 'post' },
  )

  return {
    isZoomed: computed(() => zoomedScales.value.length > 0),
    isZoomedByTouch: computed(() =>
      allZoomed.value.some((name) => {
        const handle = getHandle(name)
        return !!handle && touched.has(handle)
      }),
    ),
  }
}
