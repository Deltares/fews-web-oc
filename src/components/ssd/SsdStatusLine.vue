<template>
  <div
    ref="line"
    class="ssd-status-line"
    :class="{
      'ssd-status-line--shown': text,
      'ssd-status-line--corner': hasCorner,
    }"
    data-testid="ssd-status"
  >
    <UiIcon
      v-if="text"
      name="mdi-alert-outline"
      size="sm"
      class="tw:text-(--ui-warning)"
    />
    <!-- Always there, so that a screen reader says a text that appears in it -->
    <output :aria-live="quiet ? 'off' : 'polite'">{{ text }}</output>
    <UiButton
      v-if="canRetry"
      size="sm"
      variant="outlined"
      :loading="isRetrying"
      @click="emit('retry')"
      >{{ t('ssd.retry') }}</UiButton
    >
  </div>
</template>

<script setup lang="ts">
/**
 * Says above a schematic display why the drawing is not what the controls say.
 * Without a status it takes no room.
 */
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { formatPictureTimes } from '@/lib/map/pictureStatus'
import type { DrawingStatus } from '@/lib/ssd/drawingStatus'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { useCurrentTime } from '@/services/useCurrentTime'

const props = defineProps<{
  status?: DrawingStatus
  isRetrying?: boolean
  /** While playing the changes are not announced */
  quiet?: boolean
}>()

const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()

// The buttons of a dashboard panel can be in the corner, over the line
const panel = useDashboardPanel()
const hasCorner = computed(() => !!panel && !panel.hasActions.value)

const canRetry = computed(() => {
  const { status } = props
  if (status?.kind === 'failed') return status.canRetry
  return status?.kind === 'notRefreshed' || status?.kind === 'listFailed'
})

// The text gets a date when the day changes, also when nothing else does
const currentTime = useCurrentTime()

const text = computed(() => (props.status ? getText(props.status) : undefined))

function getText(status: DrawingStatus): string {
  switch (status.kind) {
    case 'failed':
      return getFailedText(status)
    case 'notRefreshed':
      return `${t('ssd.notRefreshed')} ${t('ssd.loadedAt', { time: getLoadedTime(status.loadedAt) })}`
    case 'old':
      return t('ssd.loadedAt', { time: getLoadedTime(status.loadedAt) })
    case 'listFailed':
      return status.isLatestShown
        ? `${t('ssd.listFailed')} ${t('ssd.showingLatest')}`
        : t('ssd.listFailed')
    case 'outside': {
      const [time] = formatPictureTimes(status.time)
      return `${t('ssd.outside', { time })} ${t('ssd.showingLatest')}`
    }
  }
}

function getFailedText({
  time,
  shown,
}: Extract<DrawingStatus, { kind: 'failed' }>): string {
  if (!shown) return t('ssd.failedDrawing')
  const [failedTime, shownTime] = time
    ? formatPictureTimes(time, shown.time)
    : [undefined, shown.time && formatPictureTimes(shown.time)[0]]
  const failed = failedTime
    ? t('ssd.failed', { time: failedTime })
    : t('ssd.failedLatest')
  const still = shownTime
    ? t('ssd.stillShowing', { time: shownTime })
    : t('ssd.stillShowingLoaded', { time: getLoadedTime(shown.loadedAt) })
  return `${failed} ${still}`
}

function getLoadedTime(loadedAt: Date): string {
  const dates = [loadedAt, currentTime.value] as const
  // In whole minutes: seconds say no more here
  const [loaded, now] = dates.map((date) => new Date(date).setSeconds(0, 0))
  return formatPictureTimes(new Date(loaded), new Date(now))[0]
}

// The button goes when it has helped: the focus stays at the display
const line = useTemplateRef('line')
watch(canRetry, (isShown) => {
  if (isShown || !line.value?.contains(document.activeElement)) return
  line.value.parentElement?.focus({ preventScroll: true })
})
</script>

<style scoped>
/* Over the top of the display, so that the drawing only moves when the line
   would cover it, see SsdComponent */
.ssd-status-line {
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ui-on-surface);
  background: var(--ui-surface);
  font-size: var(--ui-font-size);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.ssd-status-line--shown {
  min-height: calc(var(--ui-control-height-sm) + 8px);
  padding: 3px 8px;
  border-block-end: 1px solid var(--ui-warning);
}

/* Two small buttons with the border around them */
.ssd-status-line--shown.ssd-status-line--corner {
  padding-inline-end: calc(2 * var(--ui-control-height-sm) + 20px);
}
</style>
