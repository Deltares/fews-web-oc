// @vitest-environment jsdom
import { expect, it } from 'vite-plus/test'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import type { Map } from 'maplibre-gl'
import { useCooperativeGestures } from '@/services/useCooperativeGestures'

function createMap() {
  const container = document.createElement('div')
  let isOn = false
  const cooperativeGestures = {
    isEnabled: () => isOn,
    enable: () => {
      isOn = true
      container.innerHTML = `<div class="maplibregl-cooperative-gesture-screen">
        <div class="maplibregl-desktop-message">English</div>
        <div class="maplibregl-mobile-message">English</div></div>`
    },
    disable: () => {
      isOn = false
      container.innerHTML = ''
    },
  }
  const map = { cooperativeGestures, getContainer: () => container }
  return { map: map as unknown as Map, container, cooperativeGestures }
}

it('is on and off with its own texts, for a map that comes later', async () => {
  const { map, container, cooperativeGestures } = createMap()
  const shown = shallowRef<Map>()
  const isOn = ref(true)
  const texts = ref({ touch: 'Zwei Finger', wheel: 'Strg' })
  const scope = effectScope()
  scope.run(() => useCooperativeGestures(shown, isOn, texts))
  const text = () => container.textContent?.replaceAll(/\s+/g, ' ').trim()

  shown.value = map
  await nextTick()
  expect(cooperativeGestures.isEnabled()).toBe(true)
  expect(text()).toBe('Strg Zwei Finger')

  texts.value = { touch: 'Two fingers', wheel: 'Ctrl' }
  await nextTick()
  expect(text()).toBe('Ctrl Two fingers')

  isOn.value = false
  await nextTick()
  expect(cooperativeGestures.isEnabled()).toBe(false)
  scope.stop()
})
