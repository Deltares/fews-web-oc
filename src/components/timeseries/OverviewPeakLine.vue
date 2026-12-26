<template>
  <div
    v-if="first || extension"
    ref="root"
    class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1 tw:border-b tw:border-border tw:bg-surface tw:px-2 tw:py-0.5 tw:text-(length:--ui-font-size) tw:text-on-surface"
    data-testid="overview-peak-line"
  >
    <div
      class="tw:flex tw:min-w-0 tw:flex-[1_1_15rem] tw:items-center tw:gap-2"
    >
      <UiIcon name="mdi-information-outline" size="sm" class="tw:shrink-0" />
      <output>
        <template v-if="extension">{{ extensionText }} </template>
        <template v-if="first">{{ getText(first) }}</template>
      </output>
      <UiTooltip v-if="others.length > 0" toggleable type="description">
        <template #activator="{ props: trigger }">
          <UiButton
            v-bind="trigger"
            variant="text"
            size="sm"
            :aria-label="t('charts.peak.others', others.length)"
            >+{{ others.length }}</UiButton
          >
        </template>
        <div v-for="message in others" :key="message.peak.id">
          {{ getText(message) }}
        </div>
      </UiTooltip>
    </div>
    <div class="tw:ms-auto tw:flex tw:flex-wrap tw:gap-1">
      <UiButton
        v-if="first && first.place !== 'noValue'"
        variant="outlined"
        size="sm"
        @click="run(() => emit('extend', first!))"
        >{{ getExtendLabel(first) }}</UiButton
      >
      <UiButton
        v-if="extension"
        variant="outlined"
        size="sm"
        @click="run(() => emit('restore'))"
        >{{
          t('charts.peak.back', { day: d(extension.previousEdge, 'day') })
        }}</UiButton
      >
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * One line that says that the highest value in the overview of the thresholds
 * is not in the chart, with a button for the period that has it, and back.
 */
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiTooltip } from '@/components/ui/tooltip'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { PeakMessage, PeriodExtension } from '@/services/useOverviewPeaks'

const props = defineProps<{
  /** The highest level first */
  messages: PeakMessage[]
  /** The longer period that the user chose here */
  extension?: PeriodExtension
  /** The day until which the period would go for a peak */
  getEdgeDay: (message: PeakMessage) => Date
}>()
const emit = defineEmits<{ extend: [message: PeakMessage]; restore: [] }>()

const { t } = useI18n()
const { d } = useDisplayDateFormat()
const root = useTemplateRef<HTMLElement>('root')

const first = computed(() => props.messages.at(0))
const others = computed(() => props.messages.slice(1))

const extensionText = computed(() => {
  const { side, day } = props.extension!
  const key = side === 'before' ? 'extendedFrom' : 'extendedUntil'
  return t(`charts.peak.${key}`, { day: d(day, 'day') })
})

function getText({ peak, place, parameterName }: PeakMessage): string {
  const values = {
    name: parameterName ? `${parameterName}, ` : '',
    value: peak.value,
    time: d(peak.time, 'shortDateTime'),
  }
  return t(`charts.peak.${place}`, values)
}

function getExtendLabel(message: PeakMessage): string {
  const key = message.place === 'before' ? 'showFrom' : 'showUntil'
  return t(`charts.peak.${key}`, { day: d(props.getEdgeDay(message), 'day') })
}

/** The button that is pressed goes away: the next one gets its focus */
async function run(action: () => void) {
  action()
  await nextTick()
  const buttons = root.value?.querySelectorAll('button')
  buttons?.item(buttons.length - 1)?.focus({ preventScroll: true })
}
</script>
