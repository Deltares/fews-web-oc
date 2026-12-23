import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActionRequest, TimeSeriesEvent } from '@deltares/fews-pi-requests'

const mocks = vi.hoisted(() => ({
  postTimeSeriesEdit: vi.fn(),
}))

vi.mock('@deltares/fews-pi-requests', () => ({
  PiWebserviceProvider: vi.fn(function () {
    return {
      postTimeSeriesEdit: mocks.postTimeSeriesEdit,
    }
  }),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => undefined,
}))

import { postTimeSeriesEdit } from '@/services/useTimeSeries/index.ts'

describe('postTimeSeriesEdit', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('uses per-series header version when provided, falls back to default version, and always sends UTC timeZone', async () => {
    mocks.postTimeSeriesEdit.mockResolvedValue(undefined)

    const requests: ActionRequest[] = [
      {
        key: 'series-1',
        request: '/timeseries?series=1',
        editRequest: '/timeseries/edit?series=1',
      },
      {
        key: 'series-2',
        request: '/timeseries?series=2',
        editRequest: '/timeseries/edit?series=2',
      },
    ]
    const data: Record<string, TimeSeriesEvent[]> = {
      'series-1': [{ date: '2025-01-01', time: '00:00:00', value: '10' }],
      'series-2': [{ date: '2025-01-01', time: '00:00:00', value: '20' }],
    }

    await postTimeSeriesEdit(
      'https://example.test/FewsWebServices',
      requests,
      data,
      '1.30',
      'Z',
      {
        'series-2': { version: '1.33', timeZone: '+01:00' },
      },
    )

    expect(mocks.postTimeSeriesEdit).toHaveBeenCalledTimes(2)
    expect(mocks.postTimeSeriesEdit).toHaveBeenNthCalledWith(
      1,
      'https://example.test/FewsWebServices/timeseries/edit?series=1',
      {
        version: '1.30',
        timeZone: '0.0',
        timeSeries: [{ events: data['series-1'] }],
      },
    )
    expect(mocks.postTimeSeriesEdit).toHaveBeenNthCalledWith(
      2,
      'https://example.test/FewsWebServices/timeseries/edit?series=2',
      {
        version: '1.33',
        timeZone: '0.0',
        timeSeries: [{ events: data['series-2'] }],
      },
    )
  })

  it('skips series whose editRequest is missing or empty', async () => {
    mocks.postTimeSeriesEdit.mockResolvedValue(undefined)

    const requests: ActionRequest[] = [
      {
        key: 'series-empty',
        request: '/timeseries?series=empty',
        editRequest: '',
      },
      {
        key: 'series-missing',
        request: '/timeseries?series=missing',
      },
    ]
    const data: Record<string, TimeSeriesEvent[]> = {
      'series-empty': [{ date: '2025-01-01', time: '00:00:00', value: '10' }],
      'series-missing': [{ date: '2025-01-01', time: '00:00:00', value: '20' }],
    }

    await postTimeSeriesEdit(
      'https://example.test/FewsWebServices',
      requests,
      data,
      '1.30',
      'Z',
    )

    expect(mocks.postTimeSeriesEdit).not.toHaveBeenCalled()
  })
})
