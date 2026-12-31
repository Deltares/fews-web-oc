<template>
  <UiSelect
    class="tw:ms-auto tw:min-w-32"
    :aria-label="t('periodFilter.period')"
    :items="
      activeOptions.map((option) => ({ value: option.id, label: option.title }))
    "
    :model-value="selectedOption?.id ?? null"
    style="--ui-select-width: 8rem"
    @update:model-value="
      numSecondsBack =
        relativePeriodOptions.find((option) => option.id === $event)
          ?.numSecondsBack ?? null
    "
  />
</template>

<script setup lang="ts">
import UiSelect from '@/components/ui/select/UiSelect.vue'

import type { RelativePeriod } from '@/lib/period'
import {
  formatPeriodTitle,
  relativePeriodOptions,
  type RelativePeriodOption,
} from '@/lib/period/options'
import { Duration } from 'luxon'
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  type?: 'onlyLong' | 'onlyShort'
}

const { type } = defineProps<Props>()

const period = defineModel<RelativePeriod | null>({ required: true })

const { locale, t, te } = useI18n()

const options = computed(() =>
  relativePeriodOptions.map((option) => ({
    ...option,
    title: formatPeriodTitle(option.duration, t, te, locale.value),
  })),
)

const weekInSeconds = Duration.fromObject({ weeks: 1 }).as('seconds')
const activeOptions = computed(() => {
  if (type === 'onlyLong') {
    return options.value.filter(
      (option) =>
        option.numSecondsBack === null ||
        option.numSecondsBack >= weekInSeconds,
    )
  }
  if (type === 'onlyShort') {
    return options.value.filter(
      (option) =>
        option.numSecondsBack !== null &&
        option.numSecondsBack <= weekInSeconds,
    )
  }
  return options.value
})

const selectedOption = ref<RelativePeriodOption>()

const numSecondsBack = computed<number | null>({
  get: () => {
    if (!period.value) return null
    return -period.value.startOffsetSeconds
  },
  set: (newNumSecondsBack) => {
    if (newNumSecondsBack === null) {
      period.value = null
    } else {
      const newPeriod = {
        startOffsetSeconds: -newNumSecondsBack,
        endOffsetSeconds: 0,
      }
      if (
        period.value?.startOffsetSeconds !== newPeriod.startOffsetSeconds ||
        period.value?.endOffsetSeconds !== newPeriod.endOffsetSeconds
      ) {
        period.value = newPeriod
      }
    }
  },
})

watchEffect(() => {
  selectedOption.value = relativePeriodOptions.find(
    (option) => option.numSecondsBack === numSecondsBack.value,
  )
})

watchEffect(() => {
  numSecondsBack.value = selectedOption.value?.numSecondsBack ?? null
})
</script>
