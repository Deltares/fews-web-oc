import { describe, expect, it } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import { getLayerSummary, type LayerSummaryState } from '@/lib/map/layerSummary'

const { t } = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en },
}).global

const summarize = (state: Partial<LayerSummaryState>) =>
  getLayerSummary({ hasTaskRun: false, ...state }, (key, named) =>
    t(key, named ?? {}),
  )

const hour = { id: '1 hour', type: 'sum', label: '1 hour', shortLabel: '1h' }
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${from + i}`)

describe('getLayerSummary', () => {
  it('says nothing about what the layer does not have', () => {
    expect(summarize({})).toEqual([])
  })

  it('has the period in short, and in full for screen readers', () => {
    expect(summarize({ aggregation: hour })).toEqual([
      { id: 'period', text: '1h', label: 'Accumulation 1 hour' },
    ])
  })

  it('has the icon of a period without a short text', () => {
    const aggregation = { ...hour, shortLabel: '', icon: 'mdi-made-up' }
    expect(summarize({ aggregation })[0]).toMatchObject({ icon: 'mdi-made-up' })
  })

  it('counts the members only when they are numbered from 1', () => {
    const textOf = (id: string, ids: string[]) =>
      summarize({ member: { id, ids } })[0]
    expect(textOf('3', range(1, 50))).toMatchObject({
      text: 'm 3/50',
      label: 'member 3 of 50',
    })
    expect(textOf('0', range(0, 50)).text).toBe('m 0')
    expect(textOf('101', range(101, 150)).text).toBe('m 101')
    expect(textOf('control', ['control', 'high']).text).toBe('m control')
  })

  it('marks a chosen task run', () => {
    expect(summarize({ hasTaskRun: true })).toHaveLength(1)
  })
})
