import { describe, expect, it, vi } from 'vite-plus/test'
import { addForecastLegend } from './filter'

vi.mock('@/services/useDisplayConfig', () => ({ fetchActions: vi.fn() }))
vi.mock('@/services/useTimeSeries', () => ({ fetchTimeSeriesHeaders: vi.fn() }))

const added = (forecastLegend: string | undefined, ...names: string[]) => ({
  forecastLegend,
  subplot: { items: names.map((legend) => ({ legend })) },
})
const getNames = ({ subplot }: ReturnType<typeof added>) =>
  subplot.items.map(({ legend }) => legend)

describe('addForecastLegend', () => {
  it('keeps one line and number for a run that both have', () => {
    const chart = added('Model: [1] 24-12 00:00', 'Level [1]')
    expect(
      addForecastLegend({ forecastLegend: 'Model: [1] 24-12 00:00' }, chart),
    ).toBe('Model: [1] 24-12 00:00')
    expect(getNames(chart)).toEqual(['Level [1]'])
  })

  it('gives another run with the same number the next free one', () => {
    const chart = added(
      'Other [9]: [1] 24-12 00:00\nModel: [2] 24-12 00:00',
      'Pier [1] [1]',
      'Level [2] Forecast',
      'Observed',
    )
    expect(
      addForecastLegend(
        { forecastLegend: 'Model: [1] 24-12 00:00\nModel: [2] 23-12 00:00' },
        chart,
      ),
    ).toBe(
      'Model: [1] 24-12 00:00\nModel: [2] 23-12 00:00\nOther [9]: [3] 24-12 00:00',
    )
    expect(getNames(chart)).toEqual([
      'Pier [1] [3]',
      'Level [1] Forecast',
      'Observed',
    ])
  })

  it('takes the legend of the added chart when there is none yet', () => {
    expect(addForecastLegend({}, added('Model: [1] 24-12'))).toBe(
      'Model: [1] 24-12',
    )
    expect(
      addForecastLegend({ forecastLegend: 'A: [1]' }, added(undefined)),
    ).toBe('A: [1]')
  })
})
