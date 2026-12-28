import { describe, expect, it } from 'vite-plus/test'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  getKeptLayer,
  getKeptName,
  isSamePicture,
  type KeptPicture,
} from '@/lib/map/keptPicture'

const at = (time: string) => new Date(`2026-12-26T${time}:00`)
const member = (ensembleMemberId: string, ensembleId = 'spread') => ({
  ensembleId,
  ensembleMemberId,
})
const kept: KeptPicture = {
  layerName: 'rain',
  time: at('17:00'),
  useLastValue: true,
  elevation: 0,
  taskRunId: undefined,
  ensembleSelection: member('1'),
}
const current: AnimatedRasterLayerOptions = {
  name: 'rain',
  time: at('18:00'),
  useLastValue: true,
  elevation: 0,
  taskRunId: undefined,
  ensembleSelection: member('1'),
  aggregationLabel: '6 hours',
  style: 'blues',
  colorScaleRange: '0,30',
  useDisplayUnits: true,
}

describe('getKeptLayer', () => {
  it('has its own time, elevation, run and member, and all else of the map', () => {
    const map = {
      ...current,
      elevation: 5,
      taskRunId: 'run',
      ensembleSelection: member('2'),
    }
    expect(getKeptLayer(kept, map)).toEqual({
      ...current,
      time: at('17:00'),
    })
  })
})

describe('isSamePicture', () => {
  it.each([
    ['the time', { time: at('17:00') }, true],
    ['another time', {}, false],
    ['a member', { time: at('17:00'), ensembleSelection: member('2') }, false],
    ['a run', { time: at('17:00'), taskRunId: 'run' }, false],
    ['an elevation', { time: at('17:00'), elevation: 5 }, false],
    ['the period', { time: at('17:00'), aggregationLabel: '1 hour' }, true],
  ])('compares %s', (_, change, expected) => {
    expect(isSamePicture(kept, { ...current, ...change })).toBe(expected)
  })
})

describe('getKeptName', () => {
  const t = (key: string, named?: Record<string, unknown>) =>
    [key.split('.').at(-1), ...Object.values(named ?? {})].join(' ')
  const options = { hasMoreEnsembles: false, elevationUnit: 'm' }
  const name = (
    picture: Partial<KeptPicture>,
    map: Partial<AnimatedRasterLayerOptions> = {},
    more = {},
  ) =>
    getKeptName(
      { ...kept, ...picture },
      { ...current, ...map },
      { ...options, ...more },
      t,
    )
  const same = { time: at('17:00') }
  const run = {
    workflow: 'Rain',
    timeZero: at('06:00'),
    dispatched: at('07:30'),
  }

  it('says only what differs', () => {
    expect(name({})).toMatch(/^26 Dec.* 17:00$/)
    expect(name({ ensembleSelection: member('2') }, same)).toBe('memberName 2')
    expect(name({ elevation: -2.5 }, same)).toBe('-2.5 m')
    expect(name({ ensembleSelection: member('2') })).toMatch(
      /17:00 · memberName 2$/,
    )
  })

  it('says the time when nothing differs, or when that is asked for', () => {
    expect(name({}, same)).toMatch(/17:00$/)
    expect(
      name({ ensembleSelection: member('2') }, same, { withTime: true }),
    ).toMatch(/17:00 · memberName 2$/)
  })

  it('names the ensemble when there are more', () => {
    const picture = { ensembleSelection: member('1', 'other') }
    expect(name(picture, same, { hasMoreEnsembles: true })).toBe(
      'memberName other 1',
    )
  })

  it('names the run by its T0, and by more when that is the same', () => {
    const picture = { taskRunId: 'a', run }
    expect(name(picture, same)).toMatch(/^T0 26 Dec.* 06:00$/)
    expect(
      name(picture, same, { currentRun: { ...run, workflow: 'Snow' } }),
    ).toMatch(/06:00 Rain$/)
    expect(name(picture, same, { currentRun: run })).toMatch(
      /06:00, started 26 Dec.* 07:30$/,
    )
    expect(name({ taskRunId: 'a' }, same)).toBe('a')
    expect(name({}, { ...same, taskRunId: 'a' })).toBe('currentRun')
    // With the time of the picture its date is not said twice
    expect(name(picture)).toMatch(/17:00 · T0 06:00$/)
  })

  it('names a former run, though neither is chosen', () => {
    expect(name({ run }, same, { isOfFormerRun: true })).toMatch(/06:00$/)
  })
})
