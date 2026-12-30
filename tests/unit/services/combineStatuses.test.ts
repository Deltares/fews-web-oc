import { expect, test } from 'vite-plus/test'
import {
  combineStatuses,
  type SidePanelStatus,
} from '@/services/useSidePanelStatus'

const status = (values: Partial<SidePanelStatus>): SidePanelStatus => ({
  count: 0,
  quiet: false,
  unavailable: false,
  ...values,
})

test('has nothing to tell without a status', () => {
  expect(combineStatuses([])).toBeUndefined()
  expect(combineStatuses([status({})])).toMatchObject({ count: 0 })
})

test('puts failures before what is no failure', () => {
  expect(
    combineStatuses([
      status({ count: 4, color: 'primary', description: '4 picked runs' }),
      status({ count: 1, description: '1 import' }),
      status({ count: 2, quiet: true }),
    ]),
  ).toEqual({
    count: 3,
    color: undefined,
    quiet: false,
    unavailable: false,
    description: '4 picked runs. 1 import',
  })
  expect(
    combineStatuses([status({ count: 4, color: 'primary' })]),
  ).toMatchObject({ count: 4, color: 'primary' })
})

test('is quiet when all failures have been seen, and says what is unknown', () => {
  expect(
    combineStatuses([
      status({ count: 2, quiet: true }),
      status({ unavailable: true, description: 'Task status not available' }),
    ]),
  ).toMatchObject({
    count: 2,
    quiet: true,
    unavailable: true,
    description: 'Task status not available',
  })
})
