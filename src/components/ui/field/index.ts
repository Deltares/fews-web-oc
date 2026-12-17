/**
 * Form fields, in place of v-form and the Vuetify inputs. Each field renders
 * its label, hint and errors, validates with `rules` and registers with the
 * UiForm it is in.
 */
export { default as UiField } from './UiField.vue'
export { default as UiForm, type UiFormValidationResult } from './UiForm.vue'
export { default as UiTextField } from './UiTextField.vue'
export { default as UiTextarea } from './UiTextarea.vue'
export { default as UiNumberField } from './UiNumberField.vue'
export { default as UiCheckbox } from './UiCheckbox.vue'
export { default as UiSwitch } from './UiSwitch.vue'
export { default as UiSlider } from './UiSlider.vue'
export { default as UiFileInput } from './UiFileInput.vue'
export { default as UiColorPicker } from './UiColorPicker.vue'
export {
  evaluateRules,
  normalizeErrors,
  useFieldValidation,
  type FieldValidationResult,
  type ValidateOn,
  type ValidationRule,
} from './validation'
export type { UiFieldDensity, UiSliderOrientation } from './classes'
