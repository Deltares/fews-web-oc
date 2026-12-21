<template>
  <UiPopover label="Date range" max-width="30rem" v-model:open="open">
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
        <div class="tw:flex tw:gap-2">
          <UiDateInput
            v-model="startPickerDate"
            label="Start Date"
            :disabled="settings.liveUpdate.enabled"
          />
          <UiDateInput
            v-model="endPickerDate"
            label="End Date"
            :disabled="settings.liveUpdate.enabled"
          />
        </div>
        <UiSwitch v-model="settings.liveUpdate.enabled" label="Live Update" />
        <div class="tw:flex tw:gap-2">
          <UiNumberField
            :model-value="settings.liveUpdate.daysBeforeNow"
            @update:model-value="
              settings.liveUpdate.daysBeforeNow = $event ?? 0
            "
            label="Days Before Now"
            :min="0"
            :disabled="!settings.liveUpdate.enabled"
          />
          <UiNumberField
            :model-value="settings.liveUpdate.daysAfterNow"
            @update:model-value="settings.liveUpdate.daysAfterNow = $event ?? 0"
            label="Days After Now"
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
import UiDateInput from '@/components/ui/date-time/UiDateInput.vue'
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
const { locale } = useI18n()

const startPickerDate = computed<string | null>({
  get: () => toDisplayDateTime(settings.value.startTime).toISODate(),
  set: (date) => {
    if (date) settings.value.startTime = fromDisplayDateTimeInputValue(date)
  },
})

const endPickerDate = computed<string | null>({
  get: () => toDisplayDateTime(settings.value.endTime).toISODate(),
  set: (date) => {
    if (date) settings.value.endTime = fromDisplayDateTimeInputValue(date)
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
