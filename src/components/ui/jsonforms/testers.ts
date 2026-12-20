/*
 * Ranked testers of the JSON Forms renderer set. JSON Forms renders each ui
 * schema element with the renderer whose tester returns the highest rank;
 * the fallback (rank 0) shows a notice for anything else.
 *
 * Ranks: 0 fallback, 1 any layout (e.g. Category), 2 specific layouts and
 * basic controls, 3 controls for a format or a set of values, 4 multi-select
 * enums (arrays of unique enum values).
 */
import {
  and,
  categorizationHasCategory,
  isBooleanControl,
  isDateControl,
  isDateTimeControl,
  isEnumControl,
  isIntegerControl,
  isLayout,
  isNumberControl,
  isObjectArrayControl,
  isObjectControl,
  isOneOfEnumControl,
  isPrimitiveArrayControl,
  isStringControl,
  isTimeControl,
  or,
  rankWith,
  resolveSchema,
  schemaMatches,
  uiTypeIs,
  type JsonSchema,
  type RankedTester,
} from '@jsonforms/core'

function hasEnumValues(schema: JsonSchema | undefined): boolean {
  if (!schema) return false
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return true
  return (
    Array.isArray(schema.oneOf) &&
    schema.oneOf.length > 0 &&
    schema.oneOf.every((entry) => entry.const !== undefined)
  )
}

/** An array of unique values from an enum or a oneOf with consts */
export const isMultiEnumControl = and(
  uiTypeIs('Control'),
  schemaMatches((schema, rootSchema) => {
    if (schema.type !== 'array' || schema.uniqueItems !== true) return false
    if (!schema.items || Array.isArray(schema.items)) return false
    return hasEnumValues(resolveSchema(schema, 'items', rootSchema))
  }),
)

export const fallbackTester: RankedTester = rankWith(0, () => true)

export const layoutTester: RankedTester = rankWith(
  1,
  or(isLayout, uiTypeIs('Category')),
)
export const verticalLayoutTester: RankedTester = rankWith(
  2,
  uiTypeIs('VerticalLayout'),
)
export const horizontalLayoutTester: RankedTester = rankWith(
  2,
  uiTypeIs('HorizontalLayout'),
)
export const groupTester: RankedTester = rankWith(2, uiTypeIs('Group'))
export const categorizationTester: RankedTester = rankWith(
  2,
  and(uiTypeIs('Categorization'), categorizationHasCategory),
)
export const labelTester: RankedTester = rankWith(2, uiTypeIs('Label'))

export const stringTester: RankedTester = rankWith(2, isStringControl)
export const numberTester: RankedTester = rankWith(
  2,
  or(isNumberControl, isIntegerControl),
)
export const booleanTester: RankedTester = rankWith(2, isBooleanControl)
export const objectTester: RankedTester = rankWith(2, isObjectControl)
export const arrayTester: RankedTester = rankWith(
  2,
  or(isObjectArrayControl, isPrimitiveArrayControl),
)

export const enumTester: RankedTester = rankWith(3, isEnumControl)
export const oneOfEnumTester: RankedTester = rankWith(3, isOneOfEnumControl)
export const dateTester: RankedTester = rankWith(3, isDateControl)
export const timeTester: RankedTester = rankWith(3, isTimeControl)
export const dateTimeTester: RankedTester = rankWith(3, isDateTimeControl)

export const multiEnumTester: RankedTester = rankWith(4, isMultiEnumControl)
