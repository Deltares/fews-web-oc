/*
 * Shared bindings of the JSON Forms controls: the label with the required
 * asterisk, the description as hint, the errors as a list for UiField and the
 * merged options of the config and the ui schema.
 */
import { computeLabel, type ControlElement } from '@jsonforms/core'
import { computed, type ComputedRef } from 'vue'

export interface ControlState {
  uischema: ControlElement
  label: string
  description?: string
  required?: boolean
  errors: string
  enabled: boolean
  readonly?: boolean
  config?: Record<string, unknown>
  path: string
}

/** Splits the newline separated errors of JSON Forms into a list */
export function splitErrors(errors: string | undefined): string[] {
  if (!errors) return []
  return errors
    .split('\n')
    .map((error) => error.trim())
    .filter((error) => error.length > 0)
}

/** The config merged with the options of the ui schema element */
export function appliedOptions(
  config: Record<string, unknown> | undefined,
  options: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return { ...config, ...options }
}

export function useControlField(control: ComputedRef<ControlState>) {
  const options = computed(() =>
    appliedOptions(control.value.config, control.value.uischema.options),
  )
  const label = computed(
    () =>
      computeLabel(
        control.value.label,
        !!control.value.required,
        !!options.value.hideRequiredAsterisk,
      ) || undefined,
  )
  const hint = computed(() => control.value.description || undefined)
  const errors = computed(() => splitErrors(control.value.errors))
  const disabled = computed(() => !control.value.enabled)
  const readonly = computed(() => !!control.value.readonly)
  // A name that is unique within the form, for the native inputs
  const name = computed(() => control.value.path)
  return { options, label, hint, errors, disabled, readonly, name }
}

export interface EnumOption {
  label: string
  value: unknown
}

/**
 * The string key of an enum value, as a select item value. Enum values are
 * normally primitives; objects are keyed by their JSON so they stay distinct.
 */
export function enumKey(value: unknown): string {
  return typeof value === 'object' && value !== null
    ? JSON.stringify(value)
    : String(value)
}

/** The options of an enum as select items, whose values are strings */
export function enumItems(options: EnumOption[] | undefined) {
  return (options ?? []).map((option) => ({
    value: enumKey(option.value),
    label: option.label,
  }))
}

/** The option value of a select item value, keeping its original type */
export function enumValue(
  options: EnumOption[] | undefined,
  value: string | null,
): unknown {
  if (value === null) return undefined
  return (options ?? []).find((option) => enumKey(option.value) === value)
    ?.value
}

/** The select item value of the data of an enum control */
export function enumSelection(data: unknown): string | null {
  return data === undefined || data === null ? null : enumKey(data)
}
