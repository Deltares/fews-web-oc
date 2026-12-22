<template>
  <DateTimeTextField v-if="!hidden" v-model="timeZeroDate" label="Time zero">
    <template #append-inner>
      <UiIconButton
        icon="mdi-chevron-left"
        label="Previous time zero"
        size="sm"
        :disabled="!previousTimeZero"
        @click="setTimeZero(previousTimeZero)"
      />
      <UiIconButton
        icon="mdi-chevron-right"
        label="Next time zero"
        size="sm"
        :disabled="!nextTimeZero"
        @click="setTimeZero(nextTimeZero)"
      />
    </template>
  </DateTimeTextField>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'

import DateTimeTextField from '@/components/general/DateTimeTextField.vue'
import { configManager } from '@/services/application-config'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import { useForecastTimes } from '@/services/useForecastTimes'
import { ref, watch } from 'vue'

interface Props {
  workflowId: string | undefined
  hidden?: boolean
}
const { workflowId, hidden = false } = defineProps<Props>()

const timeZeroDate = ref<Date>(new Date())
const timeZeroString = defineModel<string>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { selectedTimeZero, nextTimeZero, previousTimeZero, valid } =
  useForecastTimes(
    baseUrl,
    () => workflowId,
    () => convertJSDateToFewsPiParameter(timeZeroDate.value),
  )

watch([selectedTimeZero, valid], ([newTimeZeroString, newValid]) => {
  // Only update the input t0 when the input is not valid
  if (!newValid) setTimeZero(newTimeZeroString)
})

function setTimeZero(date: string | undefined): void {
  if (!date) return
  timeZeroDate.value = new Date(date)
}

watch(selectedTimeZero, (newTimeZero) => {
  if (!newTimeZero) {
    timeZeroString.value = ''
    return
  }
  timeZeroString.value = convertJSDateToFewsPiParameter(new Date(newTimeZero))
})
</script>
