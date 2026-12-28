import { describe, expect, test } from 'vite-plus/test'

import de from '@/locales/de.json'
import en from '@/locales/en.json'
import {
  getExhaustiveTaskStatusCategories,
  getTaskStatusForCode,
  getTaskStatusLabelKey,
  isEndStatus,
} from './status'
import { TaskStatus, TaskStatusCategory } from './types'

describe('getExhaustiveTaskStatusCategories', () => {
  test('returns categories for which all statuses are present', () => {
    const result = getExhaustiveTaskStatusCategories([
      TaskStatus.Pending,
      TaskStatus.Running,
      TaskStatus.CompletedFullySuccessful,
      TaskStatus.Approved,
      TaskStatus.Amalgamated,
      TaskStatus.Invalid,
    ])

    expect(result).toEqual([
      TaskStatusCategory.Pending,
      TaskStatusCategory.Running,
      TaskStatusCategory.Completed,
    ])
  })

  test('does not include categories with only a subset of required statuses', () => {
    const result = getExhaustiveTaskStatusCategories([
      TaskStatus.CompletedFullySuccessful,
      TaskStatus.Approved,
      TaskStatus.CompletePartlySuccessful,
      TaskStatus.ApprovedPartlySuccessful,
    ])

    expect(result).toEqual([])
  })

  test('returns an empty array for empty input', () => {
    const result = getExhaustiveTaskStatusCategories([])

    expect(result).toEqual([])
  })
})

test('every status and category has a label in each locale', () => {
  const values = [
    ...Object.values(TaskStatus),
    ...Object.values(TaskStatusCategory),
  ]
  for (const locale of [en, de]) {
    for (const value of values) {
      const key = getTaskStatusLabelKey(value).replace('taskStatus.', '')
      expect(locale.taskStatus, value).toHaveProperty(key)
    }
  }
})

test('only a run that is pending or running can still change', () => {
  const changing = Object.values(TaskStatus).filter(
    (status) => !isEndStatus(status),
  )
  expect(changing).toEqual([TaskStatus.Pending, TaskStatus.Running])
})

test('knows the status of a code', () => {
  expect(getTaskStatusForCode('D')).toBe(TaskStatus.CompletePartlySuccessful)
  expect(getTaskStatusForCode('null')).toBeUndefined()
  expect(getTaskStatusForCode(null)).toBeUndefined()
})
