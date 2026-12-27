<template>
  <div
    class="map-status-line"
    :style="{ top }"
    @focusin="onFocusin"
    @focusout="onFocusout"
  >
    <div
      :class="{
        'map-control map-status-line__plate': text || keptTitle,
        'map-status-line__plate--failed': isFailure,
      }"
      data-testid="map-status"
    >
      <UiIcon
        v-if="isFailure"
        name="mdi-alert-circle-outline"
        size="sm"
        class="tw:text-(--ui-error)"
      />
      <!-- Told by the button that shows it, see KeptPictureControl -->
      <p
        v-if="keptTitle"
        class="map-status-line__kept"
        data-testid="kept-title"
      >
        <span class="map-status-line__side">B</span>{{ keptTitle }}
      </p>
      <!-- Always there, so that a screen reader says a text that appears in it.
           The buttons are outside, so that they are not said with it. -->
      <output
        :aria-live="quiet ? 'off' : 'polite'"
        :class="{ 'tw:sr-only': keptTitle }"
        >{{ text }}</output
      >
      <UiButton
        v-if="isFailure"
        size="sm"
        variant="outlined"
        :loading="isRetrying"
        @click="emit('retry')"
        >{{ t('mapStatus.retry') }}</UiButton
      >
      <UiButton
        v-else-if="hint && text && !status"
        size="sm"
        variant="outlined"
        @click="emit('zoomToLayer')"
        >{{ t('mapStatus.zoomToData') }}</UiButton
      >
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Says at the top of the map why the picture is not what the controls say, or
 * else that the data cannot be seen in this view. It never says what the
 * weather is: without a picture nobody knows.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { ExtentHint } from '@/lib/map/extent'
import { formatPictureTimes, type PictureStatus } from '@/lib/map/pictureStatus'
import { useMapFocusReturn } from '@/services/useMapFocusReturn'

const props = defineProps<{
  status?: PictureStatus
  hint?: ExtentHint
  /** Something that is told for a short time, when there is no status */
  note?: string
  /** The map shows the kept picture B: what the rest says is not of that */
  keptTitle?: string
  /** The distance to the top of the map, below the controls */
  top: string
  /** While playing the changes are not announced */
  quiet?: boolean
  isRetrying?: boolean
}>()

const emit = defineEmits<{ retry: []; zoomToLayer: [] }>()

const { t } = useI18n()
const { onFocusin, onFocusout } = useMapFocusReturn()

const isFailure = computed(
  () =>
    !props.keptTitle &&
    (props.status?.kind === 'failed' || props.status?.kind === 'layerFailed'),
)

const text = computed(() => {
  const { status, hint, note, keptTitle } = props
  if (keptTitle) return undefined
  if (!status) return hint ? t(`mapStatus.${hint}`) : note
  if (status.kind === 'otherTime') {
    const [time] = formatPictureTimes(status.time)
    return t('mapStatus.otherTime', { time })
  }
  if (status.kind !== 'loading' && status.kind !== 'failed') {
    return t(`mapStatus.${status.kind}`)
  }
  if (!status.time) return t(`mapStatus.${status.kind}Picture`)
  const [time, shownTime] = formatPictureTimes(status.time, status.shownTime)
  const parts = [t(`mapStatus.${status.kind}`, { time })]
  if (shownTime) parts.push(t('mapStatus.shows', { time: shownTime }))
  else if (status.isEarlier) parts.push(t('mapStatus.showsEarlier'))
  return parts.join(' · ')
})
</script>

<style scoped>
/* Between the controls on the left and the column of MapLibre on the right */
.map-status-line {
  position: absolute;
  inset-inline: 8px calc(var(--ui-control-height) + 20px);
  /* Above the map and its legend, below the panels of the controls (3) */
  z-index: 2;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.map-status-line__plate {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 3px 8px;
  min-height: var(--ui-control-height);
  color: var(--ui-on-surface);
  background-color: color-mix(in srgb, var(--ui-surface) 94%, transparent);
  font-size: var(--ui-font-size);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  pointer-events: auto;
}

.map-status-line__kept {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-weight: 600;
}

.map-status-line__side {
  min-width: 1.6em;
  padding-inline: 0.4em;
  border-radius: var(--ui-radius-control);
  background: var(--ui-primary);
  color: var(--ui-on-primary);
  line-height: 1.6;
  text-align: center;
}

/* The button goes below the text when that would become too narrow beside it */
.map-status-line__plate > output {
  flex: 1 1 9em;
}

.map-status-line__plate > button {
  margin-inline-start: auto;
}

.map-status-line__plate--failed {
  border-color: var(--ui-error);
  border-inline-start-width: 4px;
}
</style>
