import type { TaskRun } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { convertFewsPiTaskRunToTaskRun } from './convert'

const run = {
  id: 'run-a',
  workflowId: 'river',
  status: 'approved',
  time0: '2026-12-28T00:00:00Z',
} as TaskRun

describe('convertFewsPiTaskRunToTaskRun', () => {
  it.each(['whatIfScenarioId', 'whatIfId', 'whatIfTemplateId'])(
    'is of a what-if with a %s, also without its scenario',
    (name) => {
      const whatIf = { ...run, [name]: 'dry' } as TaskRun
      expect(convertFewsPiTaskRunToTaskRun(whatIf).isWhatIf).toBe(true)
    },
  )

  it('is not of a what-if without', () => {
    expect(convertFewsPiTaskRunToTaskRun(run)).not.toHaveProperty('isWhatIf')
  })
})
