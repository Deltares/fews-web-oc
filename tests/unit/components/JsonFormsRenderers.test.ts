import { describe, expect, it } from 'vite-plus/test'
import type {
  JsonSchema,
  TesterContext,
  UISchemaElement,
} from '@jsonforms/core'
import type { WhatIfTemplate } from '@deltares/fews-pi-requests'
import { uiRenderers } from '@/components/ui/jsonforms'
import ArrayControl from '@/components/ui/jsonforms/controls/ArrayControl.vue'
import BooleanControl from '@/components/ui/jsonforms/controls/BooleanControl.vue'
import DateControl from '@/components/ui/jsonforms/controls/DateControl.vue'
import DateTimeControl from '@/components/ui/jsonforms/controls/DateTimeControl.vue'
import EnumControl from '@/components/ui/jsonforms/controls/EnumControl.vue'
import MultiEnumControl from '@/components/ui/jsonforms/controls/MultiEnumControl.vue'
import NumberControl from '@/components/ui/jsonforms/controls/NumberControl.vue'
import ObjectControl from '@/components/ui/jsonforms/controls/ObjectControl.vue'
import OneOfEnumControl from '@/components/ui/jsonforms/controls/OneOfEnumControl.vue'
import StringControl from '@/components/ui/jsonforms/controls/StringControl.vue'
import TimeControl from '@/components/ui/jsonforms/controls/TimeControl.vue'
import FallbackRenderer from '@/components/ui/jsonforms/FallbackRenderer.vue'
import CategorizationLayout from '@/components/ui/jsonforms/layouts/CategorizationLayout.vue'
import GroupLayout from '@/components/ui/jsonforms/layouts/GroupLayout.vue'
import HorizontalLayout from '@/components/ui/jsonforms/layouts/HorizontalLayout.vue'
import LabelRenderer from '@/components/ui/jsonforms/layouts/LabelRenderer.vue'
import VerticalLayout from '@/components/ui/jsonforms/layouts/VerticalLayout.vue'
import {
  appliedOptions,
  enumItems,
  enumSelection,
  enumValue,
  splitErrors,
} from '@/components/ui/jsonforms/control'
import {
  controlPaths,
  errorPaths,
  groupClasses,
  groupHeadingTag,
  hasErrorsIn,
} from '@/components/ui/jsonforms/layout'
import { generateJsonSchema, getErrorsForProperties } from '@/lib/whatif'

/** The renderer JSON Forms' DispatchRenderer would pick */
function rendererFor(uischema: UISchemaElement, schema: JsonSchema) {
  const context: TesterContext = { rootSchema: schema, config: {} }
  let best: { rank: number; renderer: unknown } = { rank: -1, renderer: null }
  for (const entry of uiRenderers) {
    const rank = entry.tester(uischema, schema, context)
    if (rank > best.rank) best = { rank, renderer: entry.renderer }
  }
  return best.renderer
}

const control = (property: string, options?: Record<string, unknown>) =>
  ({
    type: 'Control',
    scope: `#/properties/${property}`,
    options,
  }) as UISchemaElement

// A What-if template with every property type it supports
const templateProperties = [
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
    id: 'option',
    type: 'multiProperty',
    name: 'Option',
    defaultValue: 'a',
    selectionOptions: [{ code: 'a', label: 'A' }],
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
  { id: 'dryRun', type: 'boolean', name: 'Dry run', defaultValue: false },
  {
    id: 'start',
    type: 'dateTime',
    name: 'Start',
    defaultValue: '2024-03-01T00:00:00Z',
    cardinalTimeStep: { timeZone: 'GMT', unit: 'hour', multiplier: 6 },
    relativeViewPeriod: { unit: 'day', start: '-1', end: '1' },
  },
  {
    id: 'template',
    type: 'whatIfTemplateId',
    name: 'Template',
    templateId: 'base',
  },
  { id: 'config', type: 'configFile', name: 'Config', default: 'a.xml' },
] as unknown as NonNullable<WhatIfTemplate['properties']>

describe('JSON Forms renderer ranking', () => {
  const schema = generateJsonSchema(templateProperties)

  it.each([
    ['name', StringControl],
    ['scenario', OneOfEnumControl],
    ['option', OneOfEnumControl],
    ['factor', NumberControl],
    ['members', NumberControl],
    ['dryRun', BooleanControl],
    ['start', DateTimeControl],
    ['template', StringControl],
    ['config', StringControl],
  ])('renders the generated What-if property %s', (property, renderer) => {
    expect(rendererFor(control(property), schema)).toBe(renderer)
  })

  it('renders the other controls by schema and format', () => {
    const other: JsonSchema = {
      type: 'object',
      properties: {
        notes: { type: 'string' },
        color: { type: 'string', enum: ['red', 'green'] },
        day: { type: 'string', format: 'date' },
        at: { type: 'string', format: 'time' },
        tags: {
          type: 'array',
          uniqueItems: true,
          items: { type: 'string', enum: ['a', 'b'] },
        },
        levels: { type: 'array', items: { type: 'number' } },
        stations: {
          type: 'array',
          items: { type: 'object', properties: { id: { type: 'string' } } },
        },
        reservoir: {
          type: 'object',
          properties: { level: { type: 'number' } },
        },
        anything: {},
      },
    }
    expect(rendererFor(control('notes', { multi: true }), other)).toBe(
      StringControl,
    )
    expect(rendererFor(control('color'), other)).toBe(EnumControl)
    expect(rendererFor(control('day'), other)).toBe(DateControl)
    expect(rendererFor(control('at'), other)).toBe(TimeControl)
    expect(rendererFor(control('tags'), other)).toBe(MultiEnumControl)
    expect(rendererFor(control('levels'), other)).toBe(ArrayControl)
    expect(rendererFor(control('stations'), other)).toBe(ArrayControl)
    expect(rendererFor(control('reservoir'), other)).toBe(ObjectControl)
    expect(rendererFor(control('anything'), other)).toBe(FallbackRenderer)
  })

  it('renders the layouts and the label element', () => {
    const layout = (type: string, extra = {}) =>
      ({ type, elements: [], ...extra }) as UISchemaElement
    expect(rendererFor(layout('VerticalLayout'), schema)).toBe(VerticalLayout)
    expect(rendererFor(layout('HorizontalLayout'), schema)).toBe(
      HorizontalLayout,
    )
    expect(rendererFor(layout('Group', { label: 'G' }), schema)).toBe(
      GroupLayout,
    )
    expect(rendererFor(layout('Category', { label: 'C' }), schema)).toBe(
      VerticalLayout,
    )
    expect(
      rendererFor(
        layout('Categorization', {
          elements: [{ type: 'Category', label: 'C', elements: [] }],
        }),
        schema,
      ),
    ).toBe(CategorizationLayout)
    expect(
      rendererFor({ type: 'Label', text: 'Hi' } as UISchemaElement, schema),
    ).toBe(LabelRenderer)
  })

  it('shows a notice for unknown elements', () => {
    expect(rendererFor({ type: 'Chart' } as UISchemaElement, schema)).toBe(
      FallbackRenderer,
    )
    // A categorization without categories is not supported
    expect(
      rendererFor(
        { type: 'Categorization', elements: [] } as UISchemaElement,
        schema,
      ),
    ).toBe(VerticalLayout)
  })
})

describe('control helpers', () => {
  it('splits JSON Forms errors into a list', () => {
    expect(splitErrors('')).toEqual([])
    expect(splitErrors(undefined)).toEqual([])
    expect(splitErrors('Too high\n Not aligned \n')).toEqual([
      'Too high',
      'Not aligned',
    ])
  })

  it('lets element options override the config', () => {
    expect(
      appliedOptions(
        { hideRequiredAsterisk: false, a: 1 },
        {
          hideRequiredAsterisk: true,
        },
      ),
    ).toEqual({ hideRequiredAsterisk: true, a: 1 })
  })

  it('maps enum values of any type to select values and back', () => {
    const options = [
      { label: 'One', value: 1 },
      { label: 'Yes', value: true },
      { label: 'Wet', value: 'wet' },
    ]
    expect(enumItems(options)).toEqual([
      { value: '1', label: 'One' },
      { value: 'true', label: 'Yes' },
      { value: 'wet', label: 'Wet' },
    ])
    expect(enumValue(options, '1')).toBe(1)
    expect(enumValue(options, 'true')).toBe(true)
    expect(enumValue(options, null)).toBeUndefined()
    expect(enumSelection(1)).toBe('1')
    expect(enumSelection(undefined)).toBeNull()
  })
})

describe('layout helpers', () => {
  // Layout in layout, group in group, horizontal in group, nested object
  const nested = {
    type: 'VerticalLayout',
    elements: [
      {
        type: 'Group',
        label: 'Outer',
        elements: [
          {
            type: 'Group',
            label: 'Inner',
            elements: [
              {
                type: 'HorizontalLayout',
                elements: [
                  { type: 'Control', scope: '#/properties/a' },
                  { type: 'Control', scope: '#/properties/b' },
                ],
              },
            ],
          },
        ],
      },
      { type: 'Control', scope: '#/properties/reservoir' },
      { type: 'Label', text: 'Note' },
    ],
  } as UISchemaElement

  it('collects the data paths of the controls at any depth', () => {
    expect(controlPaths(nested, '')).toEqual(['a', 'b', 'reservoir'])
    expect(controlPaths(nested, 'settings')).toEqual([
      'settings.a',
      'settings.b',
      'settings.reservoir',
    ])
  })

  it('finds errors of controls and of properties of nested objects', () => {
    expect(hasErrorsIn(nested, '', ['b'])).toBe(true)
    expect(hasErrorsIn(nested, '', ['reservoir.level'])).toBe(true)
    expect(hasErrorsIn(nested, '', ['reservoirs'])).toBe(false)
    expect(hasErrorsIn(nested, '', ['c'])).toBe(false)
  })

  it('matches errors of getErrorsForProperties with nested controls', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        a: { type: 'number' as const },
        reservoir: {
          type: 'object' as const,
          properties: {
            level: { type: 'number' as const, maximum: 1 },
            release: { type: 'number' as const },
          },
          required: ['level', 'release'],
        },
      },
    }
    const errors = getErrorsForProperties(
      { a: 1, reservoir: { level: 2 } as unknown as string },
      schema,
      new Date(),
    )
    expect(errorPaths(errors)).toEqual(['reservoir.level', 'reservoir.release'])
    expect(hasErrorsIn(nested, '', errorPaths(errors))).toBe(true)
  })

  it('styles at most three levels of groups', () => {
    expect(groupHeadingTag(1)).toBe('h3')
    expect(groupHeadingTag(2)).toBe('h4')
    expect(groupHeadingTag(9)).toBe('h6')
    expect(groupClasses(1)).toContain('tw:rounded-(--ui-radius-container)')
    expect(groupClasses(2)).toContain('tw:border-s-2')
    expect(groupClasses(5)).toBe(groupClasses(3))
  })
})
