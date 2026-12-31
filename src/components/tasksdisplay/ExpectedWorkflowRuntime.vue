<template>
  <div class="tw:flex tw:items-center tw:gap-2">
    <UiIcon name="mdi-timer" /> {{ t('workflow.expectedRuntime') }}:
    {{ formattedRuntime }}
  </div>
</template>
<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useI18n } from 'vue-i18n'
import { WorkflowItem } from '@/lib/workflows'
import { computed } from 'vue'

const { t } = useI18n()

interface Props {
  workflow: WorkflowItem | undefined
}

const props = defineProps<Props>()

const placeholder = '—'
const formattedRuntime = computed<string>(() => {
  const runtime = props.workflow?.expectedRuntimeSeconds ?? null
  if (runtime === null) return placeholder

  const secondsInMinute = 60
  const secondsInHour = 60 * secondsInMinute
  const secondsInDay = 24 * secondsInHour

  let factor: number
  let unit: string
  if (runtime > secondsInDay) {
    factor = 1 / secondsInDay
    unit = 'days'
  } else if (runtime > secondsInHour) {
    factor = 1 / secondsInHour
    unit = 'hours'
  } else if (runtime > secondsInMinute) {
    factor = 1 / secondsInMinute
    unit = 'minutes'
  } else {
    factor = 1
    unit = 'seconds'
  }
  const formattedRunTimeString = (runtime * factor).toFixed(1)
  return t(`workflow.runtime.${unit}`, { value: formattedRunTimeString })
})
</script>
