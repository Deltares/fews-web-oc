import { createPinia, setActivePinia } from 'pinia'
import { computed } from 'vue'
import { describe, expect, it } from 'vite-plus/test'
import { useLocationNamesStore } from '@/stores/locationNames'

describe('useLocationNamesStore', () => {
  // The thresholds panel can be drawn before the map has loaded the locations
  it('updates what already asked for a name when the names arrive', () => {
    setActivePinia(createPinia())
    const store = useLocationNamesStore()
    const name = computed(() => store.byId('a') ?? 'a')
    expect(name.value).toBe('a')

    store.addLocationNames([
      { locationId: 'a', locationName: 'Weir', lat: '0', lon: '0' },
    ])

    expect(name.value).toBe('Weir')
  })
})
