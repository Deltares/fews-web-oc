import { describe, expect, it } from 'vite-plus/test'
import { getControlPath } from '@jsonforms/core'
import type {
  WhatIfScenarioDescriptor,
  WhatIfTemplate,
} from '@deltares/fews-pi-requests'
import {
  convertPropertiesToFewsPi,
  generateJsonSchema,
  getErrorsForProperties,
  getJsonDataFromProperties,
} from './utils'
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
    const schemaOf = (
      type: 'number' | 'integer',
      required = true,
      limits: { minimum?: number; maximum?: number } = { minimum: 1 },
    ) => ({
      type: 'object' as const,
      properties: { level: { type, title: 'Level', ...limits } },
      required: required ? ['level'] : [],
    })
    const keywordsOf = (
      value: string | number | undefined,
      type: 'number' | 'integer' = 'number',
      required = true,
      limits: { minimum?: number; maximum?: number } = { minimum: 1 },
    ) =>
      getErrorsForProperties(
        { level: value },
        schemaOf(type, required, limits),
        referenceTime,
      ).map((error) => error.keyword)

    it.each(['12.5', ' 7 ', '1e3', 3, 2.5])('takes %j as a number', (value) => {
      expect(keywordsOf(value)).toEqual([])
    })

    it('takes leading-point decimal text as a number', () => {
      expect(keywordsOf('.5', 'number', true, { minimum: 0 })).toEqual([])
      expect(keywordsOf('.5', 'number', true, { minimum: 1 })).toEqual([
        'minimum',
      ])
    })

    it.each([0, '0'])(
      'accepts %j as a number and checks limits against 0',
      (value) => {
        expect(keywordsOf(value, 'number', true, { minimum: 0 })).toEqual([])
        expect(keywordsOf(value, 'integer', true, { minimum: 0 })).toEqual([])
        expect(keywordsOf(value, 'number', true, { minimum: 1 })).toEqual([
          'minimum',
        ])
      },
    )

    it.each([-5, -0.5, '-5', '-0.5', ' -2.25 '])(
      'accepts negative number %j and checks its limits',
      (value) => {
        expect(
          keywordsOf(value, 'number', true, { minimum: -10, maximum: 0 }),
        ).toEqual([])
        expect(keywordsOf(value, 'number', true, { minimum: 0 })).toEqual([
          'minimum',
        ])
      },
    )

    it('checks limits on numeric text', () => {
      expect(keywordsOf('12.5', 'number', true, { maximum: 10 })).toEqual([
        'maximum',
      ])
      expect(keywordsOf('11.5', 'integer', true, { maximum: 10 })).toEqual([
        'type',
        'maximum',
      ])
      expect(keywordsOf('-2.5', 'integer', true, { minimum: 0 })).toEqual([
        'type',
        'minimum',
      ])
    })

    it.each(['12,5', '1.000,5', '0x10', 'Infinity', '12abc', '1 000'])(
      'does not take %j as a number',
      (value) => {
        expect(keywordsOf(value)).toEqual(['type'])
      },
    )

    it('reports only the type error and no range error when text is not a number', () => {
      expect(keywordsOf('0x10', 'number', true, { minimum: 20 })).toEqual([
        'type',
      ])
      expect(keywordsOf('0x10', 'integer', true, { minimum: 20 })).toEqual([
        'type',
      ])
      expect(
        keywordsOf('Infinity', 'number', true, { minimum: 1, maximum: 10 }),
      ).toEqual(['type'])
      expect(
        keywordsOf('-Infinity', 'number', true, { minimum: 1, maximum: 10 }),
      ).toEqual(['type'])
      expect(
        keywordsOf(Number.POSITIVE_INFINITY, 'number', true, { maximum: 10 }),
      ).toEqual(['type'])
      expect(
        keywordsOf(Number.NEGATIVE_INFINITY, 'number', true, { minimum: 1 }),
      ).toEqual(['type'])
      expect(keywordsOf(Number.NaN, 'number', true, { minimum: 1 })).toEqual([
        'type',
      ])
    })

    it('does not take "0x10" as an integer', () => {
      expect(keywordsOf('0x10', 'integer')).toEqual(['type'])
      expect(keywordsOf('16', 'integer')).toEqual([])
    })

    it('names stored text in the message, and not what has no text', () => {
      const messageOf = (value: string | number, type: 'number' | 'integer') =>
        getErrorsForProperties({ level: value }, schemaOf(type), referenceTime)
          .map((error) => error.message)
          .join()
      expect(messageOf('0x10', 'number')).toBe(
        '"Level" must be a number, "0x10" is not',
      )
      expect(messageOf('12,5', 'integer')).toBe(
        '"Level" must be an integer, "12,5" is not',
      )
      expect(messageOf(Number.NaN, 'number')).toBe('"Level" must be a number')
    })

    it('checks the step exactly, also for large numbers', () => {
      const schema = {
        type: 'object' as const,
        properties: {
          level: { type: 'number' as const, title: 'Level', multipleOf: 0.1 },
        },
      }
      const messagesOf = (level: number) =>
        getErrorsForProperties({ level }, schema, referenceTime).map(
          (error) => error.message,
        )
      expect(messagesOf(0.3)).toEqual([])
      expect(messagesOf(-1.1)).toEqual([])
      expect(messagesOf(0)).toEqual([])
      expect(messagesOf(600000000.3)).toEqual([])
      expect(messagesOf(1e21)).toEqual([])
      for (const level of [0.35, 600000000.35, 0.1000000000001, 1e-7]) {
        expect(messagesOf(level)).toEqual(['"Level" must be a multiple of 0.1'])
      }
    })

    it.each(['', '   ', undefined])(
      'takes %j as an empty field: missing when required',
      (value) => {
        // Not the number 0, which would be below the minimum
        expect(keywordsOf(value)).toEqual(['required'])
        expect(keywordsOf(value, 'integer')).toEqual(['required'])
      },
    )

    it.each(['', '   ', undefined])(
      'has no error for %j when the property is not required',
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

  it('keeps valid scenarios with defaults (including 0) and optional empty fields unchanged in the sent payload', () => {
    const templateProperties = [
      {
        id: 'offset',
        type: 'number',
        name: 'Offset',
        defaultValue: 0,
        minValue: 0,
      },
      {
        id: 'delta',
        type: 'number',
        name: 'Delta',
        defaultValue: -1.5,
        minValue: -10,
      },
      {
        id: 'count',
        type: 'integer',
        name: 'Count',
        defaultValue: 0,
        minValue: 0,
      },
      {
        id: 'optionalText',
        type: 'number',
        name: 'Optional text',
        minValue: 1,
      },
      {
        id: 'optionalMissing',
        type: 'number',
        name: 'Optional missing',
        minValue: 1,
      },
      {
        id: 'start',
        type: 'dateTime',
        name: 'Start',
        defaultValue: '2024-03-01T00:00:00Z',
      },
    ] as unknown as NonNullable<WhatIfTemplate['properties']>
    const scenarioProperties = [
      { id: 'delta', type: 'number', value: '-2.5' },
      { id: 'optionalText', type: 'number', value: '' },
    ] as unknown as NonNullable<WhatIfScenarioDescriptor['properties']>

    const generated = generateJsonSchema(templateProperties)
    const schema = {
      ...generated,
      required: ['offset', 'delta', 'count', 'start'],
    }
    const data = getJsonDataFromProperties(
      templateProperties,
      scenarioProperties,
    )
    expect(data).toEqual({
      offset: 0,
      delta: '-2.5',
      count: 0,
      optionalText: '',
      optionalMissing: undefined,
      start: '2024-03-01T00:00:00Z',
    })
    expect(getErrorsForProperties(data, schema, referenceTime)).toEqual([])
    expect(convertPropertiesToFewsPi(data, templateProperties)).toEqual({
      offset: 0,
      delta: '-2.5',
      count: 0,
      optionalText: '',
      optionalMissing: undefined,
      start: '2024-03-01T00:00:00Z',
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
