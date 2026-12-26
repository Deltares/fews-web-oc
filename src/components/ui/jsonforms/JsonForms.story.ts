import type { JsonSchema7, UISchemaElement } from '@jsonforms/core'
import { JsonForms } from '@jsonforms/vue'
import type { WhatIfTemplate } from '@deltares/fews-pi-requests'
import { computed, defineComponent, h, provide, ref, type PropType } from 'vue'
import {
  generateJsonSchema,
  getErrorsForProperties,
  getJsonDataFromProperties,
  type ScenarioData,
} from '@/lib/whatif'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { frame, frameProps, type FrameProps } from '../storyFrame'
import { createJsonFormsAjv, uiJsonFormsConfig, uiRenderers } from '.'

/**
 * A JSON Forms form with the renderer set and the validation model of the
 * What-if form: no JSON Forms validation, errors from
 * getErrorsForProperties as `additional-errors`.
 */
function form(
  schema: JsonSchema7,
  uischema: UISchemaElement | undefined,
  initial: Record<string, unknown>,
  referenceTime = new Date(),
) {
  return defineComponent({
    props: {
      ...frameProps,
      width: { type: String, default: '640px' },
      variant: { type: String as PropType<string>, default: undefined },
      locale: { type: String, default: undefined },
    },
    setup(props) {
      if (props.locale) void setI18nLanguage(i18n, props.locale)
      const data = ref<Record<string, unknown>>(structuredClone(initial))
      provide('whatIfReferenceTime', ref(referenceTime))
      const ajv = createJsonFormsAjv()
      const errors = computed(() =>
        getErrorsForProperties(
          data.value as ScenarioData,
          schema,
          referenceTime,
        ),
      )
      const resolvedUiSchema = computed(() =>
        props.variant && uischema
          ? withCategorizationVariant(uischema, props.variant)
          : uischema,
      )
      return () =>
        frame(props as FrameProps, () => [
          h('div', { style: { width: props.width, maxWidth: '100%' } }, [
            h(JsonForms, {
              schema,
              uischema: resolvedUiSchema.value,
              data: data.value,
              renderers: uiRenderers,
              ajv,
              config: uiJsonFormsConfig,
              validationMode: 'NoValidation',
              additionalErrors: errors.value,
              onChange: (event: { data: Record<string, unknown> }) =>
                (data.value = event.data),
            }),
          ]),
          h('output', { 'data-testid': 'data' }, JSON.stringify(data.value)),
        ])
    },
  })
}

function withCategorizationVariant(
  uischema: UISchemaElement,
  variant: string,
): UISchemaElement {
  const visit = (element: UISchemaElement): UISchemaElement => {
    const elements = (element as { elements?: UISchemaElement[] }).elements
    const next = elements
      ? { ...element, elements: elements.map(visit) }
      : element
    return element.type === 'Categorization'
      ? { ...next, options: { ...element.options, variant } }
      : next
  }
  return visit(uischema)
}

const scope = (property: string) => `#/properties/${property}`

const nestedSchema: JsonSchema7 = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    locked: { type: 'boolean', title: 'Lock settings' },
    lower: { type: 'number', title: 'Lower' },
    upper: { type: 'number', title: 'Upper' },
    reservoir: {
      type: 'object',
      title: 'Reservoir',
      properties: {
        level: { type: 'number', title: 'Level', maximum: 5 },
        release: { type: 'number', title: 'Release' },
      },
    },
    mode: { type: 'string', title: 'Mode', enum: ['fast', 'slow'] },
    limit: { type: 'integer', title: 'Limit', maximum: 10 },
    advanced: { type: 'boolean', title: 'Show advanced' },
    notes: { type: 'string', title: 'Notes' },
  },
}

const nestedUiSchema = {
  type: 'VerticalLayout',
  elements: [
    {
      type: 'VerticalLayout',
      elements: [{ type: 'Control', scope: scope('name') }],
    },
    { type: 'Control', scope: scope('locked') },
    {
      type: 'Group',
      label: 'Settings',
      rule: {
        effect: 'DISABLE',
        condition: { scope: scope('locked'), schema: { const: true } },
      },
      elements: [
        {
          type: 'Group',
          label: 'Bounds',
          elements: [
            {
              type: 'HorizontalLayout',
              elements: [
                { type: 'Control', scope: scope('lower') },
                { type: 'Control', scope: scope('upper') },
              ],
            },
          ],
        },
        { type: 'Control', scope: scope('reservoir') },
      ],
    },
    { type: 'Control', scope: scope('advanced') },
    {
      type: 'Categorization',
      label: 'Sections',
      elements: [
        {
          type: 'Category',
          label: 'General',
          elements: [{ type: 'Control', scope: scope('mode') }],
        },
        {
          type: 'Category',
          label: 'Limits',
          elements: [{ type: 'Control', scope: scope('limit') }],
        },
        {
          type: 'Category',
          label: 'Advanced',
          rule: {
            effect: 'SHOW',
            condition: { scope: scope('advanced'), schema: { const: true } },
          },
          elements: [{ type: 'Control', scope: scope('notes') }],
        },
      ],
    },
    { type: 'Label', text: 'Unsupported elements show a notice:' },
    { type: 'Chart' },
  ],
} as UISchemaElement

/** Nested layouts, groups, objects, categories, rules and errors */
export const Nested = form(nestedSchema, nestedUiSchema, {
  name: 'Run 1',
  locked: false,
  lower: 1,
  upper: 2,
  reservoir: { level: 6, release: 1 },
  mode: 'fast',
  limit: 20,
  advanced: false,
})

/** The generated form of a What-if template, with a stepped date-time */
const whatIfProperties = [
  { id: 'name', type: 'string', name: 'Name', defaultValue: 'run' },
  {
    id: 'scenario',
    type: 'enumProperty',
    name: 'Scenario',
    defaultValue: 'wet',
    values: [
      { code: 'wet', label: 'Wet' },
      { code: 'dry', label: 'Dry' },
    ],
  },
  {
    id: 'factor',
    type: 'number',
    name: 'Factor',
    defaultValue: 0.5,
    minValue: 0,
    maxValue: 1,
  },
  {
    id: 'members',
    type: 'integer',
    name: 'Members',
    defaultValue: 3,
    minValue: 1,
    maxValue: 50,
  },
  {
    id: 'period',
    type: 'integer',
    name: 'Simulation period [seconds]',
    defaultValue: 86400,
  },
  { id: 'dryRun', type: 'boolean', name: 'Dry run', defaultValue: false },
  {
    id: 'start',
    type: 'dateTime',
    name: 'Start',
    defaultValue: '2024-03-01T00:00:00.000Z',
    cardinalTimeStep: { timeZone: 'GMT', unit: 'hour', multiplier: 6 },
    relativeViewPeriod: { unit: 'day', start: '0', end: '1' },
  },
] as unknown as NonNullable<WhatIfTemplate['properties']>

export const WhatIf = form(
  generateJsonSchema(whatIfProperties),
  undefined,
  getJsonDataFromProperties(whatIfProperties, []),
  new Date('2024-03-01T00:00:00Z'),
)

const arraySchema: JsonSchema7 = {
  type: 'object',
  properties: {
    levels: { type: 'array', title: 'Levels', items: { type: 'number' } },
    stations: {
      type: 'array',
      title: 'Stations',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', title: 'Station id' },
          active: { type: 'boolean', title: 'Active' },
        },
      },
    },
    tags: {
      type: 'array',
      title: 'Tags',
      uniqueItems: true,
      items: { type: 'string', enum: ['rain', 'snow', 'wind'] },
    },
    day: { type: 'string', format: 'date', title: 'Day' },
    at: { type: 'string', format: 'time', title: 'At' },
    remarks: { type: 'string', title: 'Remarks' },
  },
}

const arrayUiSchema = {
  type: 'VerticalLayout',
  elements: [
    { type: 'Control', scope: scope('levels') },
    { type: 'Control', scope: scope('stations') },
    { type: 'Control', scope: scope('tags') },
    { type: 'Control', scope: scope('day') },
    { type: 'Control', scope: scope('at') },
    { type: 'Control', scope: scope('remarks'), options: { multi: true } },
  ],
} as UISchemaElement

/** Arrays of numbers and objects, multi-select enums and other formats */
export const Arrays = form(arraySchema, arrayUiSchema, {
  levels: [1.5],
  stations: [],
  tags: ['rain'],
  day: '2024-03-01',
})

const numberValuesSchema: JsonSchema7 = {
  type: 'object',
  properties: {
    hex: { type: 'number', title: 'Hex', minimum: 20 },
    blankRequired: { type: 'number', title: 'Blank required', minimum: 1 },
    blankOptional: { type: 'number', title: 'Blank optional', minimum: 1 },
    zero: { type: 'number', title: 'Zero', minimum: 0 },
    negative: { type: 'number', title: 'Negative', minimum: -10 },
    numericText: { type: 'number', title: 'Numeric text' },
    nonInteger: { type: 'integer', title: 'Non-integer', maximum: 10 },
  },
  required: ['hex', 'blankRequired', 'zero', 'negative', 'numericText'],
}

/** Initial number values from a scenario: blank text, non-numbers, 0 and negative text */
export const NumberValues = form(numberValuesSchema, undefined, {
  hex: '0x10',
  blankRequired: '   ',
  blankOptional: '   ',
  zero: 0,
  negative: '-2.5',
  numericText: ' 12.5 ',
  nonInteger: 11.5,
})

/** Numbers with decimals and no step, with a step, and with many decimals */
export const ExactNumbers = form(
  {
    type: 'object',
    properties: {
      factor: { type: 'number', title: 'Factor', minimum: 0, maximum: 1 },
      offset: { type: 'number', title: 'Offset', minimum: 0.25 },
      grid: { type: 'number', title: 'Grid', multipleOf: 0.5 },
      long: { type: 'number', title: 'Long' },
      tiny: { type: 'number', title: 'Tiny' },
    },
  },
  undefined,
  { factor: 0.5, offset: 1, grid: 1.5, long: 1.23456789012345, tiny: 1e-7 },
)
