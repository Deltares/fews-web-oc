<template>
  <form
    ref="form"
    class="tw:flex tw:gap-1 tw:px-3 tw:py-2"
    :class="stacked ? 'tw:flex-col' : 'tw:flex-wrap tw:items-start'"
    novalidate
    :aria-label="t('timeControl.typePeriod')"
    data-name="time-control-period-row"
    @submit.prevent="applyFields"
  >
    <UiIconButton
      v-if="!stacked"
      class="tw:rtl:-scale-x-100"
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
      <div class="tw:min-w-min tw:flex-1" :data-period-side="field.side">
        <UiDateInput
          :model-value="field.text"
          :aria-label="`${field.label}, ${field.zone}`"
          :errors="field.errors"
          granularity="minute"
          :hour-cycle="24"
          @update:model-value="onEdit(field.side, $event)"
        >
          <template v-if="stacked" #prepend>
            <span class="tw:min-w-10 tw:text-(--ui-muted)" aria-hidden="true">
              {{ field.label }}
            </span>
          </template>
        </UiDateInput>
      </div>
    </template>
    <div class="tw:flex tw:items-center tw:gap-1">
      <UiIconButton
        v-if="stacked"
        class="tw:rtl:-scale-x-100"
        icon="mdi-chevron-left"
        :label="t('timeControl.previousPeriod')"
        type="button"
        @click="onStep(-1)"
      />
      <span
        class="tw:max-w-24 tw:px-1 tw:leading-tight tw:text-(--ui-muted)"
        data-name="time-control-period-zone"
        >{{ zone }}</span
      >
      <UiIconButton
        class="tw:rtl:-scale-x-100"
        icon="mdi-chevron-right"
        :label="t('timeControl.nextPeriod')"
        type="button"
        @click="onStep(1)"
      />
      <UiSpacer v-if="stacked" />
      <UiButton type="submit" variant="tonal">{{ t('common.apply') }}</UiButton>
    </div>
    <!-- The focus stays on the button of a step -->
    <output class="tw:sr-only">{{ announcement }}</output>
  </form>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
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
const { start, end, errors, isChanged, edit, apply, applyWaitingStep, step } =
  usePeriodDraft(() => props.period)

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

// For screen readers, as the focus can already be where the change is
const announcement = ref('')

function onEdit(side: 'start' | 'end', text: string | null) {
  announcement.value = ''
  edit(side, text)
}

function onStep(direction: 1 | -1) {
  const period = step(direction)
  if (period) announcement.value = formatPeriodRange(...period, locale.value)
  else void showError()
}

function applyFields() {
  announcement.value = ''
  if (!apply()) void showError()
}

const form = useTemplateRef('form')
/** To the first wrong field, at the part that is empty */
async function showError() {
  const field = fields.value.find(({ errors }) => errors.length > 0)
  if (!field) return
  announcement.value = `${field.label}: ${field.errors[0]}`
  await nextTick()
  const inputs = [
    ...(form.value?.querySelectorAll<HTMLInputElement>(
      `[data-period-side=${field.side}] input:not([type=hidden])`,
    ) ?? []),
  ]
  const input = inputs.find(({ value }) => !value) ?? inputs[0]
  input?.focus()
}

defineExpose({ isChanged, apply: applyFields, applyWaitingStep })
</script>
