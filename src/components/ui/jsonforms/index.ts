/**
 * The JSON Forms renderer set, in place of `@jsonforms/vue-vuetify`. Pass
 * `uiRenderers` to `<json-forms :renderers>`; the controls show their errors
 * (JSON Forms validation or `additional-errors`) through UiField.
 *
 * Supported: string (`options.multi`), number, integer, boolean
 * (`options.toggle`), enum and oneOf, multi-select enum, date, time,
 * date-time (with What-if `dateValidation`), nested objects and arrays;
 * vertical, horizontal, group, categorization (tabs, or
 * `options.variant: "stepper"`) and label elements. Anything else gets a
 * visible notice.
 */
import { createAjv, type JsonFormsRendererRegistryEntry } from '@jsonforms/core'
import { markRaw } from 'vue'
import ArrayControl from './controls/ArrayControl.vue'
import BooleanControl from './controls/BooleanControl.vue'
import DateControl from './controls/DateControl.vue'
import DateTimeControl from './controls/DateTimeControl.vue'
import EnumControl from './controls/EnumControl.vue'
import MultiEnumControl from './controls/MultiEnumControl.vue'
import NumberControl from './controls/NumberControl.vue'
import ObjectControl from './controls/ObjectControl.vue'
import OneOfEnumControl from './controls/OneOfEnumControl.vue'
import StringControl from './controls/StringControl.vue'
import TimeControl from './controls/TimeControl.vue'
import FallbackRenderer from './FallbackRenderer.vue'
import CategorizationLayout from './layouts/CategorizationLayout.vue'
import GroupLayout from './layouts/GroupLayout.vue'
import HorizontalLayout from './layouts/HorizontalLayout.vue'
import LabelRenderer from './layouts/LabelRenderer.vue'
import VerticalLayout from './layouts/VerticalLayout.vue'
import {
  arrayTester,
  booleanTester,
  categorizationTester,
  dateTester,
  dateTimeTester,
  enumTester,
  fallbackTester,
  groupTester,
  horizontalLayoutTester,
  labelTester,
  layoutTester,
  multiEnumTester,
  numberTester,
  objectTester,
  oneOfEnumTester,
  stringTester,
  timeTester,
  verticalLayoutTester,
} from './testers'

export const uiRenderers: readonly JsonFormsRendererRegistryEntry[] =
  Object.freeze([
    { tester: verticalLayoutTester, renderer: VerticalLayout },
    { tester: horizontalLayoutTester, renderer: HorizontalLayout },
    { tester: groupTester, renderer: GroupLayout },
    { tester: categorizationTester, renderer: CategorizationLayout },
    { tester: labelTester, renderer: LabelRenderer },
    { tester: stringTester, renderer: StringControl },
    { tester: numberTester, renderer: NumberControl },
    { tester: booleanTester, renderer: BooleanControl },
    { tester: enumTester, renderer: EnumControl },
    { tester: oneOfEnumTester, renderer: OneOfEnumControl },
    { tester: multiEnumTester, renderer: MultiEnumControl },
    { tester: dateTester, renderer: DateControl },
    { tester: timeTester, renderer: TimeControl },
    { tester: dateTimeTester, renderer: DateTimeControl },
    { tester: objectTester, renderer: ObjectControl },
    { tester: arrayTester, renderer: ArrayControl },
    // Category and other elements with children
    { tester: layoutTester, renderer: VerticalLayout },
    { tester: fallbackTester, renderer: FallbackRenderer },
  ])

/**
 * The JSON Forms config of the renderer set. Labels of required properties
 * get an asterisk, as with the Vuetify renderers; set `hideRequiredAsterisk`
 * in the config or the options of an element to hide it.
 */
export const uiJsonFormsConfig = Object.freeze({
  hideRequiredAsterisk: false,
})

/**
 * The Ajv instance for `<json-forms :ajv>`, which evaluates the conditions
 * of rules. JSON Forms keeps it in reactive state; marked raw, Vue does not
 * proxy it, which would break Ajv's code generation ("Identifier 'schema1'
 * has already been declared") as soon as a rule condition is compiled.
 */
export function createJsonFormsAjv() {
  return markRaw(createAjv())
}

export * from './testers'
