import { describe, expect, it } from 'vite-plus/test'
import type { Layer } from '@deltares/fews-wms-requests'
import {
  formatPictureTimes,
  getPictureStatus,
  type PictureState,
} from '@/lib/map/pictureStatus'

const at = (time: string) => new Date(`2026-12-26T${time}:00Z`)
const layer = (time: string, elevation = 0) => ({
  name: 'rain',
  time: at(time),
  elevation,
})
const drawn: PictureState = {
  layerState: 'ready',
  capabilities: { name: 'rain' } as Layer,
  times: [at('19:15'), at('20:30')],
  expectsLayer: true,
  isLayerShown: true,
  requested: layer('19:15'),
  picture: layer('19:15'),
  pictureTime: at('19:15'),
  isLoading: false,
  isRefresh: false,
}
const missing = { name: 'rain', completelyMissing: true } as Layer

describe('getPictureStatus', () => {
  it.each<[string, Partial<PictureState>, unknown]>([
    ['nothing for the picture that was asked for', {}, undefined],
    [
      'nothing while the same picture is loaded again',
      { isLoading: true, isRefresh: true },
      undefined,
    ],
    [
      'the time of the former picture',
      { requested: layer('20:30'), isLoading: true },
      {
        kind: 'loading',
        time: at('20:30'),
        shownTime: at('19:15'),
        isEarlier: false,
      },
    ],
    [
      'a former picture of the same time',
      { requested: layer('19:15', 5) },
      {
        kind: 'loading',
        time: at('19:15'),
        shownTime: undefined,
        isEarlier: true,
      },
    ],
    [
      'the first picture',
      { picture: undefined, pictureTime: undefined, isLoading: true },
      {
        kind: 'loading',
        time: at('19:15'),
        shownTime: undefined,
        isEarlier: false,
      },
    ],
    [
      'the picture that failed, also when another one is asked for',
      {
        requested: layer('20:30'),
        failed: layer('19:15'),
        picture: undefined,
      },
      { kind: 'failed', time: at('19:15'), isEarlier: false },
    ],
    [
      'a failure for another area',
      { failed: layer('19:15') },
      { kind: 'failed', time: at('19:15'), isEarlier: true },
    ],
    [
      'a refresh of the layer that failed',
      { layerState: 'failed' },
      { kind: 'layerFailed' },
    ],
    [
      'the picture that failed before the layer that did',
      { layerState: 'failed', failed: layer('19:15') },
      { kind: 'failed', time: at('19:15'), isEarlier: true },
    ],
    [
      'the picture that loads before the layer that failed',
      { layerState: 'failed', requested: layer('20:30'), isLoading: true },
      {
        kind: 'loading',
        time: at('20:30'),
        shownTime: at('19:15'),
        isEarlier: false,
      },
    ],
    [
      'the nearest time that there is, and not that it loads',
      { pictureTime: at('19:00') },
      { kind: 'otherTime', time: at('19:00') },
    ],
    [
      'another layer that is loaded',
      { layerState: 'loading' },
      { kind: 'layerLoading' },
    ],
    ['no layer', { capabilities: undefined }, { kind: 'noLayer' }],
    [
      'nothing at a node with only locations',
      { capabilities: undefined, expectsLayer: false },
      undefined,
    ],
    ['a layer without times', { times: [] }, { kind: 'noData' }],
    ['a layer without values', { capabilities: missing }, { kind: 'noData' }],
    [
      'nothing for a layer that is off',
      { isLayerShown: false, capabilities: missing },
      undefined,
    ],
    [
      'a failure without anything to switch on',
      { isLayerShown: false, capabilities: undefined, layerState: 'failed' },
      { kind: 'layerFailed' },
    ],
  ])('says %s', (_name, change, expected) => {
    expect(getPictureStatus({ ...drawn, ...change })).toEqual(expected)
  })
})

describe('formatPictureTimes', () => {
  // The parts, as the space and comma between them follow the language
  const format = (...dates: string[]) =>
    formatPictureTimes(...(dates.map((date) => new Date(date)) as [Date, Date]))

  it('is as short as it can be', () => {
    const [time, shown] = format('2026-12-26T12:30Z', '2026-12-26T11:15Z')
    expect(time).toMatch(/^\d\d:30$/)
    expect(shown).toMatch(/^\d\d:15$/)
  })

  it('has the day when that can be doubted, and the year', () => {
    expect(format('2026-12-26T12:00Z')[0]).toMatch(/26.*Dec.*:00$/)
    expect(format('2026-12-26T12:00Z', '2026-12-24T12:00Z')[1]).toMatch(/24/)
    expect(format('2026-12-26T12:00Z', '2025-12-26T12:00Z')[1]).toMatch(/2025/)
  })

  it('has the seconds when there are any', () => {
    expect(format('2026-12-26T12:00:10Z', '2026-12-26T12:00Z')).toEqual([
      expect.stringMatching(/:00:10$/),
      expect.stringMatching(/:00:00$/),
    ])
  })
})
