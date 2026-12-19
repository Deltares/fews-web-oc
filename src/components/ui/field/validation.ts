import {
  computed,
  inject,
  onBeforeUnmount,
  provide,
  ref,
  shallowReactive,
  watch,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'

export type ValidationRule<T = unknown> = (
  value: T,
) => boolean | string | Promise<boolean | string>

export type ValidateOn = 'input' | 'blur' | 'submit'

export interface FieldValidationResult {
  valid: boolean
  errors: string[]
}

export interface FormFieldHandle {
  id: string
  validate: () => Promise<FieldValidationResult>
  resetValidation: () => void
  reset: () => void
  isValid: Ref<boolean>
}

export interface FormContext {
  register: (field: FormFieldHandle) => void
  unregister: (id: string) => void
}

const formContextKey: InjectionKey<FormContext> = Symbol('ui-form-context')

export function normalizeErrors(
  messages: readonly string[] | undefined,
): string[] {
  if (!messages?.length) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of messages) {
    const trimmed = raw.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

export async function evaluateRules<T>(
  value: T,
  rules: readonly ValidationRule<T>[] | undefined,
): Promise<string[]> {
  if (!rules?.length) return []
  const errors: string[] = []
  for (const rule of rules) {
    const result = await rule(value)
    if (typeof result === 'string' && result.trim()) {
      errors.push(result.trim())
    } else if (result === false) {
      errors.push('Invalid value')
    }
  }
  return normalizeErrors(errors)
}

export function provideFormContext() {
  const fields = shallowReactive(new Map<string, FormFieldHandle>())

  const context: FormContext = {
    register(field) {
      fields.set(field.id, field)
    },
    unregister(id) {
      fields.delete(id)
    },
  }

  provide(formContextKey, context)
  return fields
}

let nextFieldId = 0

export interface UseFieldValidationOptions<T> {
  value: () => T
  rules: () => readonly ValidationRule<T>[] | undefined
  externalErrors: () => readonly string[] | undefined
  validateOn?: () => ValidateOn | undefined
  onReset?: () => void
}

export function useFieldValidation<T>(options: UseFieldValidationOptions<T>) {
  const form = inject(formContextKey, null)
  const id = `ui-field-${++nextFieldId}`
  const ruleErrors = ref<string[]>([])
  const hasValidated = ref(false)
  let runSeq = 0
  let suppressNextWatch = false

  const combinedErrors: ComputedRef<string[]> = computed(() =>
    normalizeErrors([...(options.externalErrors() ?? []), ...ruleErrors.value]),
  )

  const isValid = computed(() => combinedErrors.value.length === 0)

  async function validate(): Promise<FieldValidationResult> {
    const seq = ++runSeq
    hasValidated.value = true
    const errors = await evaluateRules(options.value(), options.rules())
    if (seq === runSeq) {
      ruleErrors.value = errors
    }
    const all = combinedErrors.value
    return { valid: all.length === 0, errors: all }
  }

  function resetValidation() {
    runSeq++
    hasValidated.value = false
    ruleErrors.value = []
  }

  function reset() {
    const before = options.value()
    options.onReset?.()
    if (!Object.is(before, options.value())) {
      suppressNextWatch = true
    }
    resetValidation()
  }

  function onBlur() {
    const mode = options.validateOn?.() ?? 'input'
    if (mode === 'blur' || mode === 'input') {
      void validate()
    }
  }

  watch(options.value, () => {
    if (suppressNextWatch) {
      suppressNextWatch = false
      return
    }
    const mode = options.validateOn?.() ?? 'input'
    if (mode === 'input' || hasValidated.value) {
      void validate()
    }
  })

  if (form) {
    form.register({ id, validate, resetValidation, reset, isValid })
    onBeforeUnmount(() => form.unregister(id))
  }

  return {
    errors: combinedErrors,
    isValid,
    validate,
    resetValidation,
    reset,
    onBlur,
  }
}
