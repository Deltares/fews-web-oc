import type { Layer } from '@deltares/fews-wms-requests'
import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { getDataInfo } from '@/lib/time/dataInfo'
import { i18n, loadLocale } from '@/plugins/i18n'

const t = (key: string, named: Record<string, unknown> = {}) =>
  i18n.global.t(key, named)

beforeAll(() => loadLocale('en-GB'))

// Without a zone in the settings times are shown in the zone of the machine
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute)
const now = at(26, 17, 22)

function layer(
  timeSeriesType: string | undefined,
  forecastTime?: Date,
  lastValueTime?: Date,
): Layer {
  return {
    keywordList: [
      { timeSeriesType, forecastTime: forecastTime?.toISOString() },
    ],
    lastValueTime: lastValueTime?.toISOString(),
  } as Layer
}

const info = (value: Layer | undefined) => getDataInfo(value, now, 'en-GB', t)

describe('what the data of a layer is', () => {
  it('names a forecast with its start and age', () => {
    expect(info(layer('EXTERNAL_FORECASTING', at(26, 1)))).toEqual([
      'Forecast · T0 01:00 · 16 h old',
      'T0 01:00 · 16 h old',
      'T0 01:00 · 16 h',
    ])
  })

  it('finds the start of a run in any of the keywords', () => {
    const value = {
      keywordList: [
        { timeSeriesType: 'EXTERNAL_FORECASTING' },
        { forecastTime: at(26, 1).toISOString() },
      ],
    } as Layer
    expect(info(value)).toContain('T0 01:00 · 16 h old')
  })

  it('leaves out the day of T0 for today and yesterday only', () => {
    const short = (runStart: Date) =>
      info(layer('EXTERNAL_FORECASTING', runStart)).at(-1)
    expect(short(at(26, 1))).toBe('T0 01:00 · 16 h')
    expect(short(at(25, 19))).toBe('T0 19:00 · 22 h')
    expect(short(at(25, 0))).toBe('T0 00:00 · 41 h')
    expect(short(at(24, 23))).toBe('T0 24 Dec 23:00 · 42 h')
    expect(short(at(20, 19))).toBe('T0 20 Dec 19:00 · 5 d')
    // A run of the future has no age, and its day is not to be guessed
    expect(short(at(27, 1))).toBe('T0 27 Dec 01:00')
  })

  it('never gives the age without T0', () => {
    for (const day of [20, 25, 26]) {
      for (const text of info(layer('EXTERNAL_FORECASTING', at(day, 1)))) {
        expect(text).toContain('T0 ')
      }
    }
  })

  it('does not call a run of another type a forecast', () => {
    expect(info(layer('SIMULATED_HISTORICAL', at(25, 1)))[0]).toBe(
      'T0 25 Dec 01:00 · 40 h old',
    )
  })

  it('gives the newest time of data without a run, never as observed', () => {
    expect(
      info(layer('EXTERNAL_HISTORICAL', undefined, at(26, 17, 0))),
    ).toEqual(['newest 17:00 · 22 min ago', '22 min ago'])
  })

  it('says nothing that FEWS does not say', () => {
    expect(info(undefined)).toEqual([])
    expect(info(layer(undefined, undefined, at(26, 17)))).toEqual([])
    expect(info(layer('EXTERNAL_HISTORICAL', undefined, at(27, 0)))).toEqual([])
  })
})
