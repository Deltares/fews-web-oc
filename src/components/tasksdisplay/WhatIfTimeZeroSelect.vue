<template>
  <DateTimeTextField
    v-if="!hidden"
    :model-value="timeZeroDate"
    :label="t('whatIfForm.timeZero')"
    @update:model-value="chooseTimeZero"
  >
    <template #append-inner>
      <UiIconButton
        icon="mdi-chevron-left"
        :label="t('whatIfForm.previousTimeZero')"
        size="sm"
        :disabled="!previousTimeZero"
        focusable-when-disabled
        @click="stepTimeZero(previousTimeZero)"
      />
      <UiIconButton
        icon="mdi-chevron-right"
        :label="t('whatIfForm.nextTimeZero')"
        size="sm"
        :disabled="!nextTimeZero"
        focusable-when-disabled
        @click="stepTimeZero(nextTimeZero)"
      />
    </template>
  </DateTimeTextField>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { usePiForecastTimes } from '@deltares/fews-web-oc-composables'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import DateTimeTextField from '@/components/general/DateTimeTextField.vue'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import { useNowDefault } from '@/services/useNowDefault'

interface Props {
  workflowId: string | undefined
  hidden?: boolean
}
const { workflowId, hidden = false } = defineProps<Props>()

// Invalid, so nothing is asked, until the time of now is known
const timeZeroDate = ref<Date>(new Date(Number.NaN))
const timeZeroString = defineModel<string>()
const { t } = useI18n()

let isChosen = false
useNowDefault((now) => {
  if (!isChosen) timeZeroDate.value = now
})

function chooseTimeZero(date: Date) {
  isChosen = true
  timeZeroDate.value = date
}

function stepTimeZero(date: string | undefined) {
  if (date) chooseTimeZero(new Date(date))
}

const { forecastTimes, loading } = usePiForecastTimes({
  filter: () =>
    workflowId === undefined || Number.isNaN(timeZeroDate.value.getTime())
      ? undefined
      : {
          workflowId,
          timeZero: convertJSDateToFewsPiParameter(timeZeroDate.value),
        },
  // Only fetch when the workflow or time zero changes. A background refresh
  // could move the time zero the user has selected.
  refresh: { policies: [] },
})

const selectedTimeZero = computed(() => forecastTimes.value?.selectedTimeZero)
const previousTimeZero = computed(
  () => forecastTimes.value?.previousTimeZeros?.[0],
)
const nextTimeZero = computed(() => forecastTimes.value?.nextTimeZeros?.[0])
const valid = computed(() => forecastTimes.value?.valid)

watch([selectedTimeZero, valid], ([newTimeZeroString, newValid]) => {
  // Only update the input t0 when the input is not valid
  if (newValid === false) setTimeZero(newTimeZeroString)
})

function setTimeZero(date: string | undefined): void {
  if (!date) return
  timeZeroDate.value = new Date(date)
}

watch([selectedTimeZero, loading], ([newTimeZero, isLoading]) => {
  if (isLoading) return
  if (!newTimeZero) {
    // Clear a previous time zero, but leave a model that never had one unset:
    // the parent only allows submitting when it is not undefined.
    if (timeZeroString.value) timeZeroString.value = ''
    return
  }
  timeZeroString.value = convertJSDateToFewsPiParameter(new Date(newTimeZero))
})
</script>
