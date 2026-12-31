<template>
  <UiPopover
    :label="t('analysis.dateRange')"
    max-width="30rem"
    v-model:open="open"
  >
    <template #activator="{ props }">
      <UiButton
        v-bind="props"
        :append-icon="open ? 'mdi-chevron-down' : 'mdi-chevron-right'"
      >
        {{ getDateRangeString() }}
      </UiButton>
    </template>

    <div class="tw:w-[min(26rem,80vw)]">
      <UiCardText>
        <UiDatePicker
          v-model="dateRange"
          mode="range"
          :label="t('download.period')"
          :disabled="settings.liveUpdate.enabled"
        />
        <UiSwitch
          v-model="settings.liveUpdate.enabled"
          :label="t('analysis.liveUpdate')"
        />
        <div class="tw:flex tw:gap-2">
          <UiNumberField
            :model-value="settings.liveUpdate.daysBeforeNow"
            @update:model-value="
              settings.liveUpdate.daysBeforeNow = $event ?? 0
            "
            :label="t('analysis.daysBeforeNow')"
            :format="{ maximumFractionDigits: 0 }"
            :min="0"
            :disabled="!settings.liveUpdate.enabled"
          />
          <UiNumberField
            :model-value="settings.liveUpdate.daysAfterNow"
            @update:model-value="settings.liveUpdate.daysAfterNow = $event ?? 0"
            :label="t('analysis.daysAfterNow')"
            :format="{ maximumFractionDigits: 0 }"
            :min="0"
            :disabled="!settings.liveUpdate.enabled"
          />
        </div>
      </UiCardText>
    </div>
  </UiPopover>
</template>

<script setup lang="ts">
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiDatePicker from '@/components/ui/date-time/UiDatePicker.vue'
import type { DatePickerValue } from '@ui-sdk/core/date-picker'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  fromDisplayDateTimeInputValue,
  getDisplayTimeZone,
  toDisplayDateTime,
} from '@/lib/date/timeZone'
import type { CollectionSettings } from '@/lib/analysis'
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'

interface Props {
  startTime: Date
  endTime: Date
}

const props = defineProps<Props>()

const settings = defineModel<CollectionSettings>('settings', { required: true })

const open = ref(false)
const { locale, t } = useI18n()

const toIsoDate = (date: Date) => toDisplayDateTime(date).toISODate() ?? ''

const dateRange = computed<DatePickerValue>({
  get: (): DatePickerValue => [
    toIsoDate(settings.value.startTime),
    toIsoDate(settings.value.endTime),
  ],
  set: (range) => {
    // Keep the current range until both dates are picked
    if (!Array.isArray(range) || range.length !== 2) return
    const [start, end] = range
    if (!start || !end) return
    settings.value.startTime = fromDisplayDateTimeInputValue(start)
    settings.value.endTime = fromDisplayDateTimeInputValue(end)
  },
})

const rangeFormatter = computed(() => {
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: getDisplayTimeZone(),
  })
})

function getDateRangeString() {
  return rangeFormatter.value.formatRange(props.startTime, props.endTime)
}
</script>
