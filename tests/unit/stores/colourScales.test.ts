import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref, watchEffect } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

import { getScaleId, useColourScalesStore } from '@/stores/colourScales'
import { fetchWmsLegend } from '@/services/useWms'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => '' },
}))
vi.mock('@/services/useWms', () => ({
  useWmsLegend: () => ref(),
  fetchWmsLegend: vi.fn(),
}))

const units: Record<string, string> = {
  rain_season: 'mm',
  snow_depth: 'cm',
  rain_month: 'mm',
}
const style = { name: 'seasonal', title: 'Seasonal' }

describe('colour scales of layers that share a style', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(fetchWmsLegend).mockImplementation(async (_, layerName) => ({
      title: `Title of ${layerName}`,
      unit: units[layerName],
      legend: [
        { lowerValue: 0, color: '#ffffff', label: '0' },
        { lowerValue: 10, color: '#0000ff', label: '10' },
      ],
    }))
  })

  const add = (layerName: string) =>
    useColourScalesStore().addScale(style, layerName, true, [style])

  it('keeps the unit and the title of each layer, both ways', async () => {
    const store = useColourScalesStore()
    const scale = (layerName: string) =>
      store.scales[getScaleId(layerName, style)]

    for (const layerName of ['rain_season', 'snow_depth', 'rain_season']) {
      await add(layerName)
    }

    expect(scale('rain_season').unit).toBe('mm')
    expect(scale('rain_season').name).toBe('Title of rain_season')
    expect(scale('snow_depth').unit).toBe('cm')
    expect(scale('snow_depth').name).toBe('Title of snow_depth')
    expect(fetchWmsLegend).toHaveBeenCalledTimes(2)
  })

  it('shares the range of the user between layers in the same unit', async () => {
    const store = useColourScalesStore()
    const range = (layerName: string) =>
      store.scales[getScaleId(layerName, style)].range
    await add('rain_season')
    await add('snow_depth')

    store.setRange(getScaleId('rain_season', style), { min: 2, max: 8 })
    await add('rain_month')
    await nextTick()

    expect(range('rain_season')).toEqual({ min: 2, max: 8 })
    expect(range('rain_month')).toEqual({ min: 2, max: 8 })
    expect(range('snow_depth')).toEqual({ min: 0, max: 10 })

    store.resetRange(getScaleId('rain_month', style))

    expect(range('rain_season')).toEqual({ min: 0, max: 10 })
  })
})
