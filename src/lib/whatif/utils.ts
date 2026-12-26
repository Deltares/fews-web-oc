import type { JsonSchema7 } from '@jsonforms/core'
import { readValueInput } from '@/lib/input/valueInput'
import type { ErrorObject } from 'ajv'
import type {
  WhatIfScenarioDescriptor,
  WhatIfTemplate,
} from '@deltares/fews-pi-requests'
import {
  convertJSDateToFewsPiParameter,
  toHumanReadableDateTime,
} from '@/lib/date'
import type { PartialWhatIfTemplateProperty } from './types'

export type TemplateProperty = NonNullable<WhatIfTemplate['properties']>[number]
export type ScenarioProperty = NonNullable<
  WhatIfScenarioDescriptor['properties']
>[number]
export type ScenarioValue = string | number | boolean | Date
export type ScenarioData = Record<string, ScenarioValue | undefined>

export interface RelativeViewPeriodOptions {
  startOffsetHours: number
  endOffsetHours: number
}
export interface CardinalTimeStepOptions {
  timeZoneOffset: number
  timeStepHours: number
}
export interface DateValidationOptions {
  relativeViewPeriod?: RelativeViewPeriodOptions
  cardinalTimeStep?: CardinalTimeStepOptions
}
export interface ExtendedJsonSchema7 extends JsonSchema7 {
  dateValidation?: DateValidationOptions
}

export const EXCLUDED_PROPERTY_IDS = ['GET_PROCESS_DATA', 'hideT0']

function isValidPropertyId(id: string | undefined) {
  return id !== undefined && !EXCLUDED_PROPERTY_IDS.includes(id)
}

/**
 * Generates a JSON schema based on an array of SecondaryWorkflowProperty objects.
 * @param properties An array of SecondaryWorkflowProperty objects.
 * @returns The generated JSON schema.
 */
export function generateJsonSchema(
  properties: WhatIfTemplate['properties'],
): ExtendedJsonSchema7 {
  const schemaProperties: NonNullable<ExtendedJsonSchema7['properties']> = {}

  properties?.forEach((property) => {
    if (!isValidPropertyId(property.id)) return

    schemaProperties[property.id] =
      convertPropertyToJsonSchemaProperty(property)
  })

  return {
    type: 'object',
    properties: schemaProperties,
    required: Object.keys(schemaProperties),
  }
}

export function getJsonDataFromProperties(
  templateProperties: WhatIfTemplate['properties'],
  scenarioProperties: WhatIfScenarioDescriptor['properties'],
) {
  const data: ScenarioData = {}

  templateProperties?.forEach((property) => {
    if (!isValidPropertyId(property.id)) return

    const schemaProperty = convertPropertyToJsonSchemaProperty(property)
    data[property.id] = schemaProperty.default
  })

  scenarioProperties?.forEach((property) => {
    if (!isValidPropertyId(property.id)) return

    if (property.type === 'enumProperty') {
      data[property.id] = property.value.code
    } else if (property.type === 'multiProperty') {
      data[property.id] = property.defaultValue
    } else if ('value' in property) {
      data[property.id] = property.value
    }
  })

  return data
}

function convertPropertyToJsonSchemaProperty(
  property: TemplateProperty,
): ExtendedJsonSchema7 {
  switch (property.type) {
    case 'string':
      return {
        type: 'string',
        default: property.defaultValue,
        title: property.name,
      }
    case 'enumProperty':
      return {
        type: 'string',
        default: property.defaultValue,
        oneOf: property.values.map((value) => ({
          const: value.code,
          title: value.label,
        })),
        title: property.name,
      }
    case 'multiProperty':
      return {
        type: 'string',
        default: property.defaultValue,
        oneOf: property.selectionOptions.map((value) => ({
          const: value.code,
          title: value.label,
        })),
        title: property.name,
      }
    case 'number':
      return {
        type: 'number',
        default: property.defaultValue,
        minimum: property.minValue,
        maximum: property.maxValue,
        title: property.name,
        description: describeLimits(property.minValue, property.maxValue),
      }
    case 'integer':
      return {
        type: 'integer',
        default: property.defaultValue,
        minimum: property.minValue,
        maximum: property.maxValue,
        title: property.name,
        description: describeLimits(property.minValue, property.maxValue),
      }
    case 'boolean':
      return {
        type: 'boolean',
        default: property.defaultValue,
        title: property.name,
      }
    case 'dateTime':
      return {
        type: 'string',
        format: 'date-time',
        default: property.defaultValue,
        title: property.name,
        dateValidation: convertPropertyToDateValidationOptions(property),
      }
    case 'whatIfTemplateId':
      return {
        type: 'string',
        title: property.name,
        default: property.templateId,
      }
    case 'configFile':
      return {
        type: 'string',
        title: property.name,
        default: property.default,
      }
    default:
      console.warn('Unsupported property type:', property)
      return {}
  }
}

// TODO: these types should come from fews-pi-requests instead; they should be
//       added to the API specification?
interface RawRelativeViewPeriod {
  unit: string
  start: string
  end: string
}

interface RawCardinalTimeStep {
  timeZone: string
  unit: string
  multiplier: number
}

function convertPropertyToDateValidationOptions(
  property: TemplateProperty,
): DateValidationOptions | undefined {
  const relativeViewPeriod = convertRelativeViewPeriodToOptions(property)
  const cardinalTimeStep = convertCardinalTimeStepToOptions(property)
  if (relativeViewPeriod || cardinalTimeStep) {
    return { relativeViewPeriod, cardinalTimeStep }
  } else {
    return undefined
  }
}

function convertRelativeViewPeriodToOptions(
  property: TemplateProperty,
): RelativeViewPeriodOptions | undefined {
  // @ts-expect-error  this field should be added to the type.
  const raw = property.relativeViewPeriod as RawRelativeViewPeriod | undefined
  if (!raw) return undefined

  return {
    startOffsetHours: convertMultiplierToHours(
      Number.parseFloat(raw.start),
      raw.unit,
    ),
    endOffsetHours: convertMultiplierToHours(
      Number.parseFloat(raw.end),
      raw.unit,
    ),
  }
}

function convertCardinalTimeStepToOptions(
  property: TemplateProperty,
): CardinalTimeStepOptions | undefined {
  // @ts-expect-error  this field should be added to the type.
  const raw = property.cardinalTimeStep as RawCardinalTimeStep | undefined
  if (!raw) return undefined

  if (raw?.timeZone !== 'GMT') {
    console.warn(
      `Only "GMT" time zone is supported; time zone "${raw.timeZone}" is ignored.`,
    )
  }
  return {
    timeZoneOffset: 0,
    timeStepHours: convertMultiplierToHours(raw.multiplier, raw.unit),
  }
}

function convertMultiplierToHours(multiplier: number, unit: string): number {
  if (unit !== 'minute' && unit !== 'day' && unit !== 'hour') {
    throw new Error(
      `Invalid unit "${unit}" for time multiplier, use "minute", "hour" or "day".`,
    )
  }
  switch (unit) {
    case 'minute':
      return multiplier / 60
    case 'hour':
      return multiplier
    case 'day':
      return multiplier * 24
    default:
      throw new Error(
        `Invalid unit "${unit}" for time multiplier, use "minute", "hour" or "day".`,
      )
  }
}

/**
 * Validates What-if properties against their JSON schema. Properties of type
 * `object` are validated recursively, so the `instancePath` of an error
 * matches the data path of the control it belongs to. Required errors follow
 * the Ajv convention: the path of the parent object plus `missingProperty`.
 */
export function getErrorsForProperties(
  properties: ScenarioData,
  schema: ExtendedJsonSchema7 | undefined,
  referenceTime: Date,
  instancePath = '',
): ErrorObject[] {
  const errors: ErrorObject[] = []
  if (!schema?.properties) return errors

  const keys = new Set([
    ...Object.keys(properties ?? {}),
    ...(schema.required ?? []),
  ])
  for (const key of keys) {
    const property = schema.properties[key] as ExtendedJsonSchema7 | undefined
    if (!property) continue

    const value = properties?.[key]
    const path = `${instancePath}/${key}`
    const title = property.title ?? key

    // Blank text for a number is an empty field, as the form shows it: it
    // is no number, and it is missing when the property is required
    const present = isBlankNumber(value, property) ? undefined : value
    if (schema.required?.includes(key)) {
      errors.push(...getRequiredErrors(present, key, title, instancePath))
    }
    if (present === undefined || present === null) continue

    errors.push(
      ...getValueErrors(present, property, path, title, referenceTime),
    )
  }

  return errors
}

/** The errors of a single, present value against its property schema */
function getValueErrors(
  value: ScenarioValue,
  property: ExtendedJsonSchema7,
  path: string,
  title: string,
  referenceTime: Date,
): ErrorObject[] {
  switch (property.type) {
    case 'object':
      return isPlainObject(value)
        ? getErrorsForProperties(
            value as ScenarioData,
            property,
            referenceTime,
            path,
          )
        : []
    case 'integer':
      return [
        ...getIntegerErrors(value, path, title),
        // One error for a value that is no number at all
        ...(readNumber(String(value)) === undefined
          ? []
          : getNumberErrors(value, path, title, property)),
      ]
    case 'number':
      return getNumberErrors(value, path, title, property)
    case 'string':
      return property.format === 'date-time' && property.dateValidation
        ? getDateTimeErrors(value, path, title, property, referenceTime)
        : []
    default:
      return []
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  )
}

function schemaPathOf(instancePath: string): string {
  return `#${instancePath.replace(/\/([^/]+)/g, '/properties/$1')}`
}

function getIntegerErrors(
  value: ScenarioValue | undefined,
  path: string,
  title: string,
): ErrorObject[] {
  if (isInteger(String(value))) return []
  return [
    {
      keyword: 'type',
      instancePath: path,
      schemaPath: `${schemaPathOf(path)}/type`,
      params: { type: 'integer' },
      message: `"${title}" must be an integer${describeStored(value)}`,
    },
  ]
}

function getRequiredErrors(
  value: ScenarioValue | undefined,
  key: string,
  title: string,
  parentPath: string,
): ErrorObject[] {
  if (value !== undefined && value !== null) return []
  return [
    {
      keyword: 'required',
      instancePath: parentPath,
      schemaPath: `${schemaPathOf(parentPath)}/required`,
      params: { missingProperty: key },
      message: `"${title}" is a required property`,
    },
  ]
}

function getNumberErrors(
  value: ScenarioValue | undefined,
  path: string,
  title: string,
  property: ExtendedJsonSchema7,
): ErrorObject[] {
  const num = readNumber(String(value))
  if (num === undefined) {
    return [
      {
        keyword: 'type',
        instancePath: path,
        schemaPath: `${schemaPathOf(path)}/type`,
        params: { type: 'number' },
        message: `"${title}" must be a number${describeStored(value)}`,
      },
    ]
  }

  const errors: ErrorObject[] = []
  const min = property.minimum
  const max = property.maximum

  if (min !== undefined && num < min) {
    errors.push({
      keyword: 'minimum',
      instancePath: path,
      schemaPath: `${schemaPathOf(path)}/minimum`,
      params: { comparison: '>=', limit: min },
      message: `"${title}" must be greater than or equal to ${min}`,
    })
  }
  if (max !== undefined && num > max) {
    errors.push({
      keyword: 'maximum',
      instancePath: path,
      schemaPath: `${schemaPathOf(path)}/maximum`,
      params: { comparison: '<=', limit: max },
      message: `"${title}" must be less than or equal to ${max}`,
    })
  }

  if (property.multipleOf && !isMultipleOf(num, property.multipleOf)) {
    errors.push({
      keyword: 'multipleOf',
      instancePath: path,
      schemaPath: `${schemaPathOf(path)}/multipleOf`,
      params: { multipleOf: property.multipleOf },
      message: `"${title}" must be a multiple of ${property.multipleOf}`,
    })
  }

  return errors
}

/** Names stored text in a message; the field for the value can't show it */
function describeStored(value: ScenarioValue | undefined): string {
  return typeof value === 'string' ? `, "${value}" is not` : ''
}

/** Counts in the decimals as written, where 0.3 is a multiple of 0.1 */
function isMultipleOf(value: number, step: number): boolean {
  const [a, b] = [toDecimal(value), toDecimal(step)]
  const decimals = Math.max(a.decimals, b.decimals)
  const scale = (n: typeof a) => n.digits * 10n ** BigInt(decimals - n.decimals)
  return scale(a) % scale(b) === 0n
}

function toDecimal(value: number): { digits: bigint; decimals: number } {
  const [mantissa, exponent = '0'] = String(value).split('e')
  const [integer, fraction = ''] = mantissa.split('.')
  return {
    digits: BigInt(integer + fraction),
    decimals: fraction.length - Number(exponent),
  }
}

function getDateTimeErrors(
  value: ScenarioValue | undefined,
  path: string,
  title: string,
  property: ExtendedJsonSchema7,
  referenceTime: Date,
): ErrorObject[] {
  const errors: ErrorObject[] = []
  const parsed = new Date(value as string)

  if (Number.isNaN(parsed.getTime())) {
    return [
      {
        keyword: 'invalid',
        instancePath: path,
        schemaPath: `${schemaPathOf(path)}/format`,
        params: {},
        message: `"${title}" must be a valid date/time string`,
      },
    ]
  }

  if (
    property.dateValidation?.cardinalTimeStep &&
    !matchesCardinalTimeStep(
      parsed,
      property.dateValidation.cardinalTimeStep.timeStepHours,
    )
  ) {
    const timeStepHours = property.dateValidation.cardinalTimeStep.timeStepHours
    errors.push({
      keyword: 'invalid',
      instancePath: path,
      schemaPath: `${schemaPathOf(path)}/dateValidation/cardinalTimeStep`,
      params: { timeStepHours },
      message: `"${title}" must be aligned to a time step of ${formatTimeStep(timeStepHours)}`,
    })
  }

  if (property.dateValidation?.relativeViewPeriod) {
    const [startDate, endDate] = computeValidDateRange(
      referenceTime,
      property.dateValidation.relativeViewPeriod,
    )
    if (parsed < startDate || parsed > endDate) {
      const message =
        parsed < startDate
          ? `"${title}" must be on or after ${toHumanReadableDateTime(startDate)}`
          : `"${title}" must be on or before ${toHumanReadableDateTime(endDate)}`
      errors.push({
        keyword: 'date-out-of-range',
        instancePath: path,
        schemaPath: `${schemaPathOf(path)}/dateValidation/relativeViewPeriod`,
        params: { startDate, endDate },
        message,
      })
    }
  }

  return errors
}

function isBlankNumber(
  value: ScenarioValue | undefined,
  property: ExtendedJsonSchema7,
) {
  return (
    (property.type === 'number' || property.type === 'integer') &&
    typeof value === 'string' &&
    value.trim() === ''
  )
}

/**
 * A number as the fields for a value read it: digits with a point for
 * decimals. Not "12,5", "0x10", "Infinity" or blank text, which `Number()`
 * takes for a number or does not tell apart from 0.
 */
function readNumber(value: string): number | undefined {
  const input = readValueInput(value)
  return input.kind === 'number' ? input.value : undefined
}

function isInteger(value: string) {
  return Number.isInteger(readNumber(value))
}

export function matchesCardinalTimeStep(
  value: Date,
  timeStepHours: number,
): boolean {
  const timestamp = value.getTime()
  const timeStepMilliseconds = timeStepHours * 60 * 60 * 1000
  return timestamp % timeStepMilliseconds === 0
}

export function computeValidDateRange(
  referenceTime: Date,
  options: RelativeViewPeriodOptions,
): [Date, Date] {
  const dateFromOffset = (offsetHours: number) =>
    new Date(referenceTime.getTime() + offsetHours * 60 * 60 * 1000)
  return [
    dateFromOffset(options.startOffsetHours),
    dateFromOffset(options.endOffsetHours),
  ]
}

/**
 * Converts scenario properties to a format compatible with the FEWS PI API.
 * @param properties - A record of property key-value pairs to be converted
 * @param template - The WhatIfTemplate that defines property types used for conversion
 * @returns A record of properties with values compatible with FEWS PI
 * @remarks
 * - If no template is provided, properties are returned as-is.
 * - Handles type-specific conversions only for:
 *   - dateTime: converts Date-like values to FEWS PI query parameter format.
 * - All other property types, including those without matching template definitions,
 *   are passed through unchanged.
 */
export function convertPropertiesToFewsPi(
  properties: Record<string, any>,
  templateProperties: PartialWhatIfTemplateProperty[] | undefined,
): Record<string, string | number> {
  if (!templateProperties) return properties as Record<string, string | number>
  const converted: Record<string, string | number> = {}
  for (const [key, property] of Object.entries(properties)) {
    const prop = templateProperties?.find((p) => p.id === key)
    if (prop?.type === 'dateTime') {
      const convertedValue = convertJSDateToFewsPiParameter(
        new Date(properties[key]),
      )
      if (convertedValue != null) {
        converted[key] = convertedValue
      }
    } else {
      converted[key] = property
    }
  }
  return converted
}

export function formatTimeStep(timeStepHours: number): string {
  const useMinutes = timeStepHours < 1
  const unit = useMinutes ? 'minute' : 'hour'
  const multiplier = useMinutes ? timeStepHours * 60 : timeStepHours

  if (multiplier === 1) return `1 ${unit}`
  return `${multiplier} ${unit}s`
}

/** The limits of a number as a hint, or undefined when it has none. */
export function describeLimits(
  min: number | undefined,
  max: number | undefined,
): string | undefined {
  const limits: string[] = []
  if (min != null) limits.push(`Min: ${min}`)
  if (max != null) limits.push(`Max: ${max}`)
  return limits.length > 0 ? limits.join(', ') : undefined
}
