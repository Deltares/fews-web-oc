import { describe, expect, test } from 'vitest'

import { getStatusIcon } from './statusIcon'

const successful = {
  filesSuccessfulCount: 3,
  filesFailedCount: 0,
  lastSuccessfulTime: '2026-01-01T12:00:00Z',
}

describe('getStatusIcon', () => {
  test.each([
    ['successful', {}],
    ['successful', { filesSuccessfulCount: 0 }],
    ['partlySuccessful', { filesFailedCount: 1 }],
    ['failed', { filesFailedCount: 1, filesSuccessfulCount: 0 }],
    [
      'neverSuccessful',
      { filesSuccessfulCount: 0, lastSuccessfulTime: undefined },
    ],
    ['suspended', { suspended: true, filesFailedCount: 1 }],
  ])('returns %s for %o', (result, overrides) => {
    expect(getStatusIcon({ ...successful, ...overrides }).result).toBe(result)
  })
})
