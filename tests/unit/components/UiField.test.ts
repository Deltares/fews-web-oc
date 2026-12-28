import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vite-plus/test'
import {
  evaluateRules,
  normalizeErrors,
  useFieldValidation,
} from '@/components/ui/field/validation'

describe('normalizeErrors', () => {
  it('returns an empty array for undefined or empty input', () => {
    expect(normalizeErrors(undefined)).toEqual([])
    expect(normalizeErrors([])).toEqual([])
  })

  it('trims whitespace, drops blanks and deduplicates preserving order', () => {
    expect(
      normalizeErrors([
        ' Required ',
        '',
        '   ',
        'Required',
        'Too short',
        ' Too short ',
      ]),
    ).toEqual(['Required', 'Too short'])
  })
})

describe('evaluateRules', () => {
  it('returns empty array when no rules are given', async () => {
    expect(await evaluateRules('abc', undefined)).toEqual([])
    expect(await evaluateRules('abc', [])).toEqual([])
  })

  it('collects sync and async string failures and maps false to a fallback message', async () => {
    const rules = [
      (v: string) => (v.length > 0 ? true : 'Required'),
      async (v: string) => (v.length >= 3 ? true : 'At least 3 characters'),
      () => false,
      (v: string) => (v.length > 0 ? true : 'Required'),
    ]
    expect(await evaluateRules('', rules)).toEqual([
      'Required',
      'At least 3 characters',
      'Invalid value',
    ])
    expect(await evaluateRules('abcd', rules)).toEqual(['Invalid value'])
  })

  it('passes when all rules return true', async () => {
    const rules = [
      (v: number) => v >= 0 || 'Must be non-negative',
      async (v: number) => v <= 10 || 'Must be at most 10',
    ]
    expect(await evaluateRules(5, rules)).toEqual([])
  })
})

describe('useFieldValidation', () => {
  it('does not immediately re-trigger validation errors on reset() with validateOn="input"', async () => {
    const scope = effectScope()
    const value = ref('Rhine')
    const field = scope.run(() =>
      useFieldValidation({
        value: () => value.value,
        rules: () => [(v: string) => v.length > 0 || 'Required'],
        externalErrors: () => [],
        validateOn: () => 'input',
        onReset: () => {
          value.value = ''
        },
      }),
    )!

    field.reset()
    await nextTick()
    expect(value.value).toBe('')
    expect(field.errors.value).toEqual([])
    expect(field.isValid.value).toBe(true)
    scope.stop()
  })
})
