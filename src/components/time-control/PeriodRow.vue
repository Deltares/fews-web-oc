<template>
  <form
    class="tw:flex tw:gap-1 tw:px-3 tw:py-2"
    :class="stacked ? 'tw:flex-col' : 'tw:items-start'"
    novalidate
    :aria-label="t('timeControl.typePeriod')"
    data-name="time-control-period-row"
    @submit.prevent="apply"
  >
    <UiIconButton
      v-if="!stacked"
      icon="mdi-chevron-left"
      :label="t('timeControl.previousPeriod')"
      type="button"
      @click="onStep(-1)"
    />
    <template v-for="field in fields" :key="field.side">
      <span
        v-if="field.side === 'end' && !stacked"
        class="tw:leading-(--ui-control-height) tw:text-(--ui-muted)"
        aria-hidden="true"
        >–</span
      >
      <UiDateInput
        :model-value="field.text"
        :aria-label="`${field.label}, ${field.zone}`"
        :errors="field.errors"
        granularity="minute"
        :hour-cycle="24"
        class="tw:flex-1"
        @update:model-value="edit(field.side, $event)"
      >
        <template v-if="stacked" #prepend>
          <span class="tw:min-w-10 tw:text-(--ui-muted)" aria-hidden="true">
            {{ field.label }}
          </span>
        </template>
      </UiDateInput>
    </template>
    <div class="tw:flex tw:items-center tw:gap-1">
      <UiIconButton
        v-if="stacked"
        icon="mdi-chevron-left"
        :label="t('timeControl.previousPeriod')"
        type="button"
        @click="onStep(-1)"
      />
      <span
        class="tw:px-1 tw:whitespace-nowrap tw:text-(--ui-muted)"
        data-name="time-control-period-zone"
        >{{ zone }}</span
      >
      <UiIconButton
        icon="mdi-chevron-right"
        :label="t('timeControl.nextPeriod')"
        type="button"
        @click="onStep(1)"
      />
      <UiSpacer v-if="stacked" />
      <UiButton type="submit" variant="tonal">{{ t('common.apply') }}</UiButton>
    </div>
    <!-- The focus stays on the button of a step -->
    <span class="tw:sr-only" role="status">{{ steppedText }}</span>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { UiDateInput } from '@/components/ui/date-time'
import { UiSpacer } from '@/components/ui/layout'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { formatPeriodRange } from '@/lib/TimeControl/periodLabel'
import type { TimeWindow } from '@/lib/TimeControl/requestWindow'
import { useSystemTimeStore } from '@/stores/systemTime'
import { usePeriodDraft, type PeriodDraftError } from './usePeriodDraft'

const props = defineProps<{
  /** The period in use; the end is exclusive */
  period: TimeWindow
  /** The fields under each other, on phones */
  stacked?: boolean
}>()

const { t, locale } = useI18n()
const store = useSystemTimeStore()
const { start, end, errors, edit, apply, step } = usePeriodDraft(
  () => props.period,
)

const errorKeys: Record<PeriodDraftError, string> = {
  incomplete: 'timeControl.enterDateTime',
  skipped: 'timeControl.skippedTime',
  endBeforeStart: 'common.endBeforeStart',
}
const getErrors = (error: PeriodDraftError | undefined) =>
  error ? [t(errorKeys[error])] : []

/** Of the date itself: summer and winter time have another name */
const getZone = (date: Date | undefined) =>
  toDisplayDateTime(date ?? store.systemTime).setLocale(locale.value)
    .offsetNameShort ?? ''

const fields = computed(() => [
  {
    side: 'start' as const,
    label: t('timeControl.from'),
    text: start.value.text,
    zone: getZone(start.value.date ?? end.value.date),
    errors: getErrors(errors.value.start),
  },
  {
    side: 'end' as const,
    label: t('timeControl.to'),
    text: end.value.text,
    zone: getZone(end.value.date ?? start.value.date),
    errors: getErrors(errors.value.end),
  },
])
const zone = computed(() =>
  [...new Set(fields.value.map((field) => field.zone))].join(' – '),
)

const steppedText = ref('')
function onStep(direction: 1 | -1) {
  const period = step(direction)
  if (period) steppedText.value = formatPeriodRange(...period, locale.value)
}
</script>
