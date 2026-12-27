<template>
  <UiDateTimePicker
    v-if="control.visible"
    v-model="date"
    :min="validRange?.[0]"
    :max="validRange?.[1]"
    :label="label"
    :name="name"
    :hint="hint"
    :hints="messages"
    :errors="errors"
    :disabled="disabled"
    :readonly="readonly"
    :required="control.required"
    data-name="jsonforms-date-time"
  >
    <template v-if="timeStepHours !== null" #append>
      <UiIconButton
        icon="mdi-chevron-down"
        :label="t('jsonForms.previousTimeStep')"
        variant="text"
        size="sm"
        :disabled="disabled || readonly || !canStep(false)"
        data-name="jsonforms-previous-time-step"
        @click="step(false)"
      />
      <UiIconButton
        icon="mdi-chevron-up"
        :label="t('jsonForms.nextTimeStep')"
        variant="text"
        size="sm"
        :disabled="disabled || readonly || !canStep(true)"
        data-name="jsonforms-next-time-step"
        @click="step(true)"
      />
    </template>
  </UiDateTimePicker>
</template>

<script setup lang="ts">
/**
 * A date-time (an ISO 8601 string) in the app-wide date-time picker (#1286).
 *
 * What-if properties can add `dateValidation` to the schema: a cardinal time
 * step aligns the value and adds buttons to step it; a relative view period
 * limits it to a range around the What-if reference time, injected as
 * `whatIfReferenceTime`. The initial value is aligned and limited and
 * written back. The time step and range are listed as hints.
 */
import type { ControlElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed, inject, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toHumanReadableDateTime } from '@/lib/date'
import { systemTimeAuthority } from '@/services/system-time'
import { useNowDefault } from '@/services/useNowDefault'
import {
  canStepDateTime,
  computeValidDateRange,
  constrainDateTime,
  formatTimeStep,
  stepDateTime,
  type DateTimeConstraints,
  type DateValidationOptions,
  type ExtendedJsonSchema7,
} from '@/lib/whatif'
import UiIconButton from '../../button/UiIconButton.vue'
import UiDateTimePicker from '../../date-time/UiDateTimePicker.vue'
import { useControlField } from '../control'

const props = defineProps(rendererProps<ControlElement>())

const { t } = useI18n()
const { control, handleChange } = useJsonFormsControl(props as ControlProps)
const { label, hint, errors, disabled, readonly, name } =
  useControlField(control)

const dateValidation = computed<DateValidationOptions | null>(
  () => (control.value.schema as ExtendedJsonSchema7).dateValidation ?? null,
)
const timeStepHours = computed<number | null>(
  () => dateValidation.value?.cardinalTimeStep?.timeStepHours ?? null,
)

const referenceTime = inject<Ref<Date> | undefined>(
  'whatIfReferenceTime',
  undefined,
)
const validRange = computed<[Date, Date] | null>(() => {
  const options = dateValidation.value?.relativeViewPeriod
  if (!options) return null
  return computeValidDateRange(
    referenceTime?.value ?? systemTimeAuthority.now(),
    options,
  )
})
const constraints = computed<DateTimeConstraints>(() => ({
  timeStepHours: timeStepHours.value,
  range: validRange.value,
}))

const messages = computed<string[]>(() => {
  const result: string[] = []
  if (timeStepHours.value) {
    result.push(
      t('jsonForms.timeStep', {
        timeStep: formatTimeStep(timeStepHours.value),
      }),
    )
  }
  if (validRange.value) {
    const [start, end] = validRange.value
    result.push(
      t('jsonForms.earliestValidTime', {
        time: toHumanReadableDateTime(start),
      }),
      t('jsonForms.latestValidTime', { time: toHumanReadableDateTime(end) }),
    )
  }
  return result
})

/** The data of the property or else the default of the schema, if a time */
function dataOrDefault(): Date | null {
  const value: unknown = control.value.data ?? control.value.schema.default
  if (typeof value !== 'string' && !(value instanceof Date)) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const initialDate = dataOrDefault()
const date = ref<Date | null>(
  initialDate && constrainDateTime(initialDate, constraints.value),
)

// Without data or default the field gets the time of now, and keeps being
// renewed as long as the user leaves it at that
if (!initialDate) {
  let fromNow: number | undefined
  useNowDefault((now) => {
    if (date.value?.getTime() !== fromNow) return
    date.value = constrainDateTime(now, constraints.value)
    fromNow = date.value.getTime()
  })
}

watch(
  date,
  (value) => {
    if (value === null) {
      if (control.value.data !== undefined) {
        handleChange(control.value.path, undefined)
      }
      return
    }
    if (Number.isNaN(value.getTime())) return
    const iso = value.toISOString()
    if (iso !== control.value.data) handleChange(control.value.path, iso)
  },
  // Write the aligned and limited initial value to the property
  { immediate: true },
)

watch(
  () => control.value.data,
  (data) => {
    if (data === undefined || data === null) return
    const updated = dataOrDefault() ?? systemTimeAuthority.now()
    // Only update on a change, to avoid a reactivity loop
    if (date.value?.getTime() === updated.getTime()) return
    date.value = updated
  },
)

function canStep(isNext: boolean): boolean {
  return (
    date.value !== null &&
    canStepDateTime(date.value, isNext, constraints.value)
  )
}

function step(isNext: boolean) {
  if (date.value === null) return
  date.value = stepDateTime(date.value, isNext, constraints.value)
}
</script>
