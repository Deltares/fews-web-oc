import { describe, expect, it } from 'vite-plus/test'
import type { LocationQuery } from 'vue-router'
import { MAX_RUNS, runsFromQuery, runsToQuery } from './runsQuery'

describe('runsFromQuery', () => {
  it('reads the ids and the run of the map', () => {
    expect(runsFromQuery({ runs: 'mc0:1,mc0:2', mapRun: 'mc0:2' })).toEqual({
      ids: ['mc0:1', 'mc0:2'],
      mapRunId: 'mc0:2',
      isCut: false,
    })
    expect(runsFromQuery({ runs: ['mc0:1', 'mc0:2'] }).ids).toHaveLength(2)
  })

  it('has nothing without them', () => {
    const queries: LocationQuery[] = [
      {},
      { runs: '' },
      { runs: null },
      { mapRun: 'a' },
    ]
    for (const query of queries) {
      expect(runsFromQuery(query)).toEqual({
        ids: [],
        mapRunId: undefined,
        isCut: false,
      })
    }
  })

  it.each([
    '<img src=x>',
    '../admin',
    'a b',
    'a&b=c',
    '%2e%2e',
    'a?b',
    '"',
    'x'.repeat(101),
  ])('leaves out %s, which is no id', (text) => {
    expect(runsFromQuery({ runs: `${text},ok`, mapRun: text })).toEqual({
      ids: ['ok'],
      mapRunId: undefined,
      isCut: true,
    })
  })

  it('has no run of the map that is not picked', () => {
    expect(runsFromQuery({ runs: 'a', mapRun: 'b' }).mapRunId).toBeUndefined()
  })

  it('takes each run once, and not too many', () => {
    expect(runsFromQuery({ runs: 'a,b,a' })).toMatchObject({
      ids: ['a', 'b'],
      isCut: false,
    })
    const many = Array.from({ length: 5000 }, (_, i) => `run${i}`)
    const { ids, isCut } = runsFromQuery({ runs: many.join(',') })
    expect(ids).toEqual(many.slice(0, MAX_RUNS))
    expect(isCut).toBe(true)
  })
})

describe('runsToQuery', () => {
  it('has nothing without picks', () => {
    const none = { runs: undefined, mapRun: undefined }
    expect(runsToQuery([], undefined)).toEqual(none)
    expect(runsToQuery([], 'current')).toEqual(none)
  })

  it('keeps the order of the picks, and only has a picked run for the map', () => {
    expect(runsToQuery(['b', 'a'], 'a')).toEqual({ runs: 'b,a', mapRun: 'a' })
    expect(runsToQuery(['b', 'a'], 'c').mapRun).toBeUndefined()
  })

  it('keeps the run of the map of too many picks', () => {
    const many = Array.from({ length: 30 }, (_, i) => `run${i}`)
    const query = runsToQuery(many, 'run29')
    expect(runsFromQuery(query as never)).toEqual({
      ids: [...many.slice(0, MAX_RUNS - 1), 'run29'],
      mapRunId: 'run29',
      isCut: false,
    })
  })
})
