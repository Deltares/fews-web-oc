import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { Map } from 'maplibre-gl'

interface GestureTexts {
  touch: string
  wheel: string
}

/**
 * While it is on, one finger and the wheel scroll the page that the map is in,
 * and the map says how it moves. MapLibre makes the texts for that when they
 * are turned on, in English.
 */
export function useCooperativeGestures(
  map: MaybeRefOrGetter<Map | undefined>,
  isOn: MaybeRefOrGetter<boolean>,
  texts: MaybeRefOrGetter<GestureTexts>,
): void {
  watch(
    () => ({ map: toValue(map), isOn: toValue(isOn), texts: toValue(texts) }),
    ({ map, isOn, texts }) => {
      const gestures = map?.cooperativeGestures
      if (!map || !gestures) return
      if (isOn && !gestures.isEnabled()) gestures.enable()
      if (!isOn && gestures.isEnabled()) gestures.disable()
      setText(map, '.maplibregl-mobile-message', texts.touch)
      setText(map, '.maplibregl-desktop-message', texts.wheel)
    },
    { immediate: true, flush: 'post' },
  )
}

function setText(map: Map, selector: string, text: string) {
  const message = map
    .getContainer()
    .querySelector(`.maplibregl-cooperative-gesture-screen ${selector}`)
  if (message) message.textContent = text
}
