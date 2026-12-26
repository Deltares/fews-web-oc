import { describe, expect, it } from 'vitest'
import { getControlPath } from '@jsonforms/core'
import { convertPropertiesToFewsPi, getErrorsForProperties } from './utils'
import type { PartialWhatIfTemplateProperty } from './types'

describe('convertPropertiesToFewsPi', () => {
  it('should convert dateTime properties to FEWS PI format', () => {
    const templateProperties: PartialWhatIfTemplateProperty[] = [
      {
        id: 'startDate',
        type: 'dateTime',
      },
      {
        id: 'endDate',
        type: 'dateTime',
      },
    ]
    const properties = {
      startDate: '2024-01-01T00:00:00Z',
      endDate: '2024-01-02T00:00:00Z',
    }
    const converted = convertPropertiesToFewsPi(properties, templateProperties)
    expect(converted).toEqual({
      startDate: '2024-01-01T00:00:00Z',
      endDate: '2024-01-02T00:00:00Z',
    })
  })

  it('should return properties unchanged if no template is provided', () => {
    const properties = {
      someKey: 'someValue',
      anotherKey: 123,
    }
    const converted = convertPropertiesToFewsPi(properties, undefined)
    expect(converted).toEqual(properties)
  })

  it('should return properties unchanged if template does not define types', () => {
    const templateProperties: PartialWhatIfTemplateProperty[] = [
      { id: 'someKey', type: 'string' },
      { id: 'anotherKey', type: 'number' },
      { id: 'multiValueKey', type: 'multiProperty' },
    ]
    const properties = {
      someKey: 'someValue',
      anotherKey: 123,
      multiValueKey: [
        { code: '1', label: 'value1' },
        { code: '2', label: 'value2' },
      ],
    }
    const converted = convertPropertiesToFewsPi(properties, templateProperties)
    expect(converted).toEqual(properties)
  })
})

describe('getErrorsForProperties', () => {
  const referenceTime = new Date('2024-03-01T00:00:00Z')

  it('reports a missing required property on the parent, like Ajv', () => {
    const schema = {
      type: 'object' as const,
      properties: { level: { type: 'number' as const, title: 'Level' } },
      required: ['level'],
    }
    const errors = getErrorsForProperties({}, schema, referenceTime)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({
      keyword: 'required',
      instancePath: '',
      params: { missingProperty: 'level' },
      message: '"Level" is a required property',
    })
    // JSON Forms appends the missing property to the path of the parent
    expect(getControlPath(errors[0])).toBe('level')
  })

  it('reports only the required error for an empty number', () => {
    const schema = {
      type: 'object' as const,
      properties: { count: { type: 'integer' as const, title: 'Count' } },
      required: ['count'],
    }
    const errors = getErrorsForProperties(
      { count: undefined },
      schema,
      referenceTime,
    )
    expect(errors.map((error) => error.keyword)).toEqual(['required'])
  })

  it('reports number, integer and range errors at the property path', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        count: {
          type: 'integer' as const,
          title: 'Count',
          minimum: 0,
          maximum: 10,
        },
      },
    }
    const errors = getErrorsForProperties(
      { count: 11.5 },
      schema,
      referenceTime,
    )
    expect(errors.map((error) => [error.keyword, error.instancePath])).toEqual([
      ['type', '/count'],
      ['maximum', '/count'],
    ])
    expect(errors[1].schemaPath).toBe('#/properties/count/maximum')
  })

  describe('a number that came as text', () => {
    const schemaOf = (type: 'number' | 'integer', required = true) => ({
      type: 'object' as const,
      properties: { level: { type, title: 'Level', minimum: 1 } },
      required: required ? ['level'] : [],
    })
    const keywordsOf = (
      value: string | number,
      type: 'number' | 'integer' = 'number',
      required = true,
    ) =>
      getErrorsForProperties(
        { level: value },
        schemaOf(type, required),
        referenceTime,
      ).map((error) => error.keyword)

    it.each(['12.5', ' 7 ', '1e3', 3, 2.5])('takes %j as a number', (value) => {
      expect(keywordsOf(value)).toEqual([])
    })

    it.each(['12,5', '1.000,5', '0x10', 'Infinity', '12abc', '1 000'])(
      'does not take %j as a number',
      (value) => {
        expect(keywordsOf(value)).toContain('type')
      },
    )

    it('does not take infinity or what is no number as a number', () => {
      expect(keywordsOf(Number.POSITIVE_INFINITY)).toContain('type')
      expect(keywordsOf(Number.NaN)).toContain('type')
    })

    it('does not take "0x10" as an integer', () => {
      expect(keywordsOf('0x10', 'integer')).toEqual(['type', 'type'])
      expect(keywordsOf('16', 'integer')).toEqual([])
    })

    it.each(['', '   '])(
      'takes blank text %j as an empty field: missing when required',
      (value) => {
        // Not the number 0, which would be below the minimum
        expect(keywordsOf(value)).toEqual(['required'])
        expect(keywordsOf(value, 'integer')).toEqual(['required'])
      },
    )

    it.each(['', '   '])(
      'has no error for blank text %j when the property is not required',
      (value) => {
        expect(keywordsOf(value, 'number', false)).toEqual([])
        expect(keywordsOf(value, 'integer', false)).toEqual([])
      },
    )

    it('leaves blank text of a property that is no number alone', () => {
      const schema = {
        type: 'object' as const,
        properties: { name: { type: 'string' as const, title: 'Name' } },
        required: ['name'],
      }
      expect(
        getErrorsForProperties({ name: '' }, schema, referenceTime),
      ).toEqual([])
    })
  })

  it('validates nested objects with nested paths', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        reservoir: {
          type: 'object' as const,
          title: 'Reservoir',
          properties: {
            level: { type: 'number' as const, title: 'Level', maximum: 5 },
            release: { type: 'number' as const, title: 'Release' },
          },
          required: ['release'],
        },
      },
    }
    const errors = getErrorsForProperties(
      { reservoir: { level: 6 } as unknown as string },
      schema,
      referenceTime,
    )
    expect(errors.map((error) => getControlPath(error))).toEqual([
      'reservoir.level',
      'reservoir.release',
    ])
    expect(errors.find((e) => e.keyword === 'maximum')?.schemaPath).toBe(
      '#/properties/reservoir/properties/level/maximum',
    )
  })

  it('validates the time step and range of date-times', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        start: {
          type: 'string' as const,
          format: 'date-time',
          title: 'Start',
          dateValidation: {
            cardinalTimeStep: { timeZoneOffset: 0, timeStepHours: 6 },
            relativeViewPeriod: { startOffsetHours: 0, endOffsetHours: 24 },
          },
        },
      },
    }
    const errors = getErrorsForProperties(
      { start: '2024-03-05T01:00:00Z' },
      schema,
      referenceTime,
    )
    expect(errors.map((error) => error.keyword)).toEqual([
      'invalid',
      'date-out-of-range',
    ])
    expect(errors.every((error) => error.instancePath === '/start')).toBe(true)
  })
})
