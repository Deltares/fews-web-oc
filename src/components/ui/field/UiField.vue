<template>
  <Field
    :name="name"
    :disabled="disabled"
    :invalid="resolvedErrors.length ? true : undefined"
    :data-density="density"
    data-name="ui-field"
    :class="fieldRootClasses"
  >
    <FieldLabel v-if="label" :class="fieldLabelClasses">
      {{ label }}
    </FieldLabel>
    <slot />
    <FieldDescription v-if="hint" :class="fieldHintClasses">
      {{ hint }}
    </FieldDescription>
    <template v-if="resolvedErrors.length">
      <FieldError
        v-for="error in resolvedErrors"
        :key="error"
        match
        :class="fieldErrorClasses"
      >
        {{ error }}
      </FieldError>
    </template>
    <FieldError v-else :class="fieldErrorClasses" />
  </Field>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@ui-sdk/vue/field'
import {
  fieldErrorClasses,
  fieldHintClasses,
  fieldLabelClasses,
  fieldRootClasses,
  type UiFieldDensity,
} from './classes'
import { normalizeErrors } from './validation'

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    hint?: string
    errors?: string[]
    disabled?: boolean
    density?: UiFieldDensity
  }>(),
  {
    label: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    disabled: false,
    density: undefined,
  },
)

const resolvedErrors = computed(() => normalizeErrors(props.errors))
</script>
