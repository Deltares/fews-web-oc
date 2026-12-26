<template>
  <div
    v-if="first || extension"
    ref="root"
    class="tw:@container tw:shrink-0 tw:border-b tw:border-border tw:bg-surface tw:px-2 tw:py-0.5 tw:text-(length:--ui-font-size) tw:text-on-surface"
    data-testid="overview-peak-line"
  >
    <div class="tw:flex tw:items-center tw:gap-2 tw:@max-md:gap-1">
      <UiIcon
        name="mdi-information-outline"
        size="sm"
        class="tw:shrink-0 tw:@max-md:hidden"
      />
      <output class="tw:min-w-0 tw:leading-tight">
        <!-- The way back says it too when there is little room -->
        <span v-if="extension" :class="{ 'tw:@max-md:sr-only': first }"
          >{{ extensionText }}
        </span>
        <template v-if="first"
          >{{
            getPeakText(first)
          }}<!-- With little room the button has to say it, not a third line --><span
            :class="{
              'tw:@max-md:sr-only': staleSince && first.place !== 'noValue',
            }"
            >{{ getPlaceText(first) }}</span
          >.{{ staleText }}</template
        >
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
      <div
        class="tw:ms-auto tw:flex tw:shrink-0 tw:gap-1 tw:@max-md:flex-col tw:@max-md:items-end"
      >
        <UiButton
          v-if="first && first.place !== 'noValue'"
          variant="outlined"
          size="sm"
          :aria-label="getExtendLabel(first)"
          @click="run(() => emit('extend', first!))"
        >
          <span class="tw:@max-md:hidden">{{ getExtendLabel(first) }}</span>
          <span class="tw:@md:hidden">{{ getExtendLabel(first, true) }}</span>
        </UiButton>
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
import { toCheckedTime } from '@/lib/thresholds/checkedTime'
import type { PeakMessage, PeriodExtension } from '@/services/useOverviewPeaks'

const props = defineProps<{
  /** In the order of the overview */
  messages: PeakMessage[]
  /** The time of the overview when its last refresh failed */
  staleSince?: Date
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

/** In the words of the overview itself */
const staleText = computed(() =>
  props.staleSince
    ? ` ${t('thresholds.notUpdated', { time: toCheckedTime(props.staleSince) })}.`
    : '',
)

const extensionText = computed(() => {
  const { side, day } = props.extension!
  const key = side === 'before' ? 'extendedFrom' : 'extendedUntil'
  return t(`charts.peak.${key}`, { day: d(day, 'day') })
})

const getPlaceText = ({ place }: PeakMessage) => t(`charts.peak.${place}`)
const getText = (message: PeakMessage) =>
  `${getPeakText(message)}${getPlaceText(message)}.`

function getPeakText(message: PeakMessage): string {
  const { peak, parameterName, isConverted } = message
  const max = isConverted
    ? t('charts.peak.maxOnly')
    : t('charts.peak.max', { value: peak.value })
  return t('charts.peak.overview', {
    peak: [parameterName, max].filter(Boolean).join(', '),
    time: d(peak.time, 'shortDateTime'),
  })
}

function getExtendLabel(message: PeakMessage, isShort = false): string {
  const side = message.place === 'before' ? 'From' : 'Until'
  const key = `show${side}${isShort ? 'Short' : ''}`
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
