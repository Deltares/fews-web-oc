import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { fetchRunOfLayer } from '@/services/useKeptPicture/fetchRunOfLayer'

const { getTaskRuns } = vi.hoisted(() => ({ getTaskRuns: vi.fn() }))
vi.mock('@deltares/fews-pi-requests', async (original) => ({
  ...(await original<object>()),
  PiWebserviceProvider: class {
    getTaskRuns = getTaskRuns
  },
}))

const runOf = (id: string, layerIds: string[] | undefined, current = true) => ({
  id,
  current,
  status: 'completed fully successful',
  time0: '2026-12-26T06:00:00Z',
  topologyAssociations: layerIds && { layerIds },
})

afterEach(() => vi.clearAllMocks())

describe('fetchRunOfLayer', () => {
  const find = () => fetchRunOfLayer('https://fews.example', 'reach', 'rain')

  it('finds the only current run with the layer', async () => {
    getTaskRuns.mockResolvedValue({
      taskRuns: [
        runOf('a', ['snow']),
        runOf('b', ['snow', 'rain']),
        runOf('c', ['rain'], false),
        runOf('d', undefined),
      ],
    })
    expect((await find())?.taskRunId).toBe('b')
    expect(getTaskRuns).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ topologyNodeId: 'reach', onlyCurrent: true }),
    )
  })

  it.each([
    ['no runs', []],
    ['no list', undefined],
    ['two workflows', [runOf('a', ['rain']), runOf('b', ['rain'])]],
  ])('does not know it with %s', async (_, taskRuns) => {
    getTaskRuns.mockResolvedValue({ taskRuns })
    expect(await find()).toBeUndefined()
  })
})
