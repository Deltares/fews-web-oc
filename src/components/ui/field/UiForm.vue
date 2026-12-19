<template>
  <form data-name="ui-form" novalidate @submit="onSubmit">
    <slot />
  </form>
</template>

<script setup lang="ts">
/**
 * A form, in place of v-form: the fields in it register themselves, and
 * `v-model` is whether they're all valid (`null` before validation). Submit
 * validates every field first and emits `submit` with `valid`. `validate`,
 * `reset` and `resetValidation` are exposed.
 */
import { nextTick, watch } from 'vue'
import { provideFormContext, type FieldValidationResult } from './validation'

export interface UiFormValidationResult {
  valid: boolean
  errors: Array<{ id: string; errorMessages: string[] }>
}

const emit = defineEmits<{
  submit: [event: SubmitEvent & { valid: boolean }]
}>()

const model = defineModel<boolean | null>({ default: null })

const fields = provideFormContext()
let suppressStatusSync = false

watch(
  () => Array.from(fields.values()).map((field) => field.isValid.value),
  (statuses) => {
    if (suppressStatusSync) return
    if (!statuses.length) {
      model.value = true
      return
    }
    model.value = statuses.every(Boolean)
  },
  { immediate: true },
)

async function validate(): Promise<UiFormValidationResult> {
  const results: Array<{ id: string; result: FieldValidationResult }> = []
  for (const field of fields.values()) {
    results.push({ id: field.id, result: await field.validate() })
  }
  const errors = results
    .filter((entry) => !entry.result.valid)
    .map((entry) => ({ id: entry.id, errorMessages: entry.result.errors }))
  const valid = errors.length === 0
  model.value = valid
  return { valid, errors }
}

function resetValidation() {
  suppressStatusSync = true
  for (const field of fields.values()) {
    field.resetValidation()
  }
  model.value = null
  void nextTick(() => {
    suppressStatusSync = false
  })
}

function reset() {
  suppressStatusSync = true
  for (const field of fields.values()) {
    field.reset()
  }
  model.value = null
  void nextTick(() => {
    suppressStatusSync = false
  })
}

async function onSubmit(event: SubmitEvent) {
  event.preventDefault()
  const { valid } = await validate()
  emit('submit', Object.assign(event, { valid }))
}

defineExpose({
  validate,
  reset,
  resetValidation,
})
</script>
