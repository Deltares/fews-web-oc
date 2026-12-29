<template>
  <div
    ref="line"
    class="map-status-line"
    :style="{ top }"
    @focusin="onFocusin"
    @focusout="onFocusout"
  >
    <div class="map-status-line__stack" data-testid="map-status-stack">
      <!-- As long as the map shows such a run -->
      <div class="map-status-line__run-slot">
        <!-- Always there, so that it is said when it appears. Without the age
             and the time of the slider, which change by themselves -->
        <span
          class="tw:sr-only"
          :aria-live="quiet ? 'off' : 'polite'"
          data-testid="map-run-spoken"
        >
          <span>{{ run?.spoken }}</span>
          <span>{{ run?.outside?.text }}</span>
        </span>
        <!-- Out of sight where it would cover the legend. It keeps its size,
             to know when there is room for it again -->
        <div
          v-if="run"
          ref="runPlate"
          class="map-control map-status-line__plate map-status-line__run"
          :class="{ 'map-status-line__run--out': !isRunIn }"
          data-testid="map-run"
        >
          <p class="map-status-line__run-text" :title="run.name">
            <span class="map-status-line__long" aria-hidden="true"
              ><NoticeFlag :word="run.flag" :isWarning="!run.isNote"
            /></span>
            <span class="map-status-line__short" aria-hidden="true"
              ><NoticeFlag :word="run.shortFlag" :isWarning="!run.isNote"
            /></span>
            <span
              v-if="run.name"
              class="map-status-line__long map-status-line__run-name"
              aria-hidden="true"
              >{{ ` · ${run.name}` }}</span
            >
            <span aria-hidden="true">{{ run.t0 }}</span>
            <span v-if="run.age" class="map-status-line__long">{{
              ` · ${run.age}`
            }}</span>
          </p>
          <p
            v-if="run.outside"
            class="map-status-line__run-outside"
            aria-hidden="true"
          >
            <span class="map-status-line__long">{{ run.outside.text }}</span>
            <span class="map-status-line__short">{{
              run.outside.shortText
            }}</span>
          </p>
          <UiButton
            v-if="canShowCurrent"
            class="map-status-line__run-button"
            size="sm"
            variant="outlined"
            :aria-label="t('runNotice.showCurrentRun')"
            @click="emit('showCurrent')"
          >
            <span class="map-status-line__long">{{
              t('runNotice.showCurrentRun')
            }}</span>
            <span class="map-status-line__short map-status-line__not-tiny">{{
              t('runNotice.showCurrent')
            }}</span>
            <span class="map-status-line__tiny">{{
              t('runNotice.current')
            }}</span>
          </UiButton>
        </div>
      </div>
      <!-- What stays at the top of the map, whatever the line says -->
      <slot />
      <div
        ref="statusPlate"
        :class="{
          'map-control map-status-line__plate': text,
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
        <!-- Always there, so that a screen reader says a text that appears in it.
             The buttons are outside, so that they are not said with it. -->
        <output :aria-live="quiet ? 'off' : 'polite'">{{ text }}</output>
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
  </div>
</template>

<script setup lang="ts">
/**
 * Says at the top of the map why the picture is not what the controls say, or
 * else that the data cannot be seen in this view. It never says what the
 * weather is: without a picture nobody knows.
 */
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import type { LegendRoom } from '@/lib/map/legendRoom'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import NoticeFlag from '@/components/general/NoticeFlag.vue'
import type { RunPlate } from '@/lib/runs/noticeText'
import type { ExtentHint } from '@/lib/map/extent'
import { formatPictureTimes, type PictureStatus } from '@/lib/map/pictureStatus'
import { useMapFocusReturn } from '@/services/useMapFocusReturn'

const props = defineProps<{
  status?: PictureStatus
  hint?: ExtentHint
  /** Something that is told for a short time, when there is no status */
  note?: string
  /** The map shows the kept picture B: what the line says is not of that */
  isOtherShown?: boolean
  /** The distance to the top of the map, below the controls */
  top: string
  /** While playing the changes are not announced */
  quiet?: boolean
  isRetrying?: boolean
  /** The run that the map shows is not the current one */
  run?: RunPlate
  /** The current run can be asked for */
  canShowCurrent?: boolean
  /** The legend, which the run must not cover */
  legendRoom?: LegendRoom
}>()

const emit = defineEmits<{
  retry: []
  zoomToLayer: []
  showCurrent: []
  /** Whether there is room for what is said of the run */
  placeRun: [isIn: boolean]
}>()

const { t } = useI18n()
const { onFocusin, onFocusout, returnFocusFrom } = useMapFocusReturn()

const isFailure = computed(
  () =>
    !props.isOtherShown &&
    (props.status?.kind === 'failed' || props.status?.kind === 'layerFailed'),
)

const text = computed(() => {
  const { status, hint, note, isOtherShown } = props
  if (isOtherShown) return undefined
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

// The run is only said here where there is room between the controls above and
// the legend. Nothing that is measured for that depends on the answer
const GAP = 8
const line = useTemplateRef('line')
const runPlate = useTemplateRef('runPlate')
const statusPlate = useTemplateRef('statusPlate')
const borderBox = { box: 'border-box' } as const
const { width: lineWidth } = useElementSize(line, undefined, borderBox)
const { width: runWidth, height: runHeight } = useElementSize(
  runPlate,
  undefined,
  borderBox,
)
const { height: statusHeight } = useElementSize(
  statusPlate,
  undefined,
  borderBox,
)
// As high as it has been, or it would come and go while the slider plays
const neededHeight = computed<{ of: string; height: number }>((former) => {
  const of = `${lineWidth.value} ${props.run?.t0} ${props.run?.name}`
  const height = runHeight.value
  return former?.of === of && former.height > height ? former : { of, height }
})
/** What stays below the run; what loads comes and goes */
const stayingHeight = computed(() =>
  text.value && props.status?.kind !== 'loading' ? statusHeight.value + GAP : 0,
)

function hasRoomForRun(): boolean {
  const { legendRoom } = props
  if (!legendRoom || !line.value || !runPlate.value) return true
  const map = legendRoom.map.getBoundingClientRect()
  const top = line.value.getBoundingClientRect().top - map.top
  const plate = runPlate.value.getBoundingClientRect()
  const isOverLegend =
    plate.left - map.left < legendRoom.right &&
    plate.right - map.left > legendRoom.left
  const end = isOverLegend ? legendRoom.top : legendRoom.bottom
  return top + neededHeight.value.height + GAP + stayingHeight.value <= end
}

const isRunIn = ref(true)
watch(
  [
    () => props.legendRoom,
    () => props.top,
    () => props.run,
    neededHeight,
    runWidth,
    stayingHeight,
  ],
  () => {
    const isIn = hasRoomForRun()
    // Before it is hidden, which would drop the focus
    if (!isIn) returnFocusFrom(runPlate.value)
    isRunIn.value = isIn
    emit('placeRun', isRunIn.value)
  },
  { flush: 'post' },
)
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
  /* For the texts of the run, which are shorter on a narrow map */
  container-type: inline-size;
}

.map-status-line__stack {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}

.map-status-line__stack > :deep(*) {
  pointer-events: auto;
}

/* Below a kept picture; the run has its own space below it */
.map-status-line__stack
  > :not(.map-status-line__run-slot)
  ~ .map-status-line__plate {
  margin-top: 8px;
}

/* One line: a long name gives way first, and its title has all of it */
.map-status-line__run-text {
  display: flex;
  flex: 1 1 0;
  margin: 0;
  white-space: pre;
}

.map-status-line__run-name {
  flex: 0 1 auto;
  min-width: 3em;
  overflow: hidden;
  text-overflow: ellipsis;
}

.map-status-line__run-outside {
  margin: 0;
}

.map-status-line__short,
.map-status-line__tiny {
  display: none;
}

@container (max-width: 34em) {
  .map-status-line__long {
    display: none;
  }

  .map-status-line__short {
    display: inline;
  }

  /* On a line of its own before it wraps within */
  .map-status-line__run-text {
    flex: 1 0 auto;
    flex-wrap: wrap;
    max-width: 100%;
  }
}

/* So that the button stays beside what is said of the run's end */
@container (max-width: 20em) {
  .map-status-line__not-tiny {
    display: none;
  }

  .map-status-line__tiny {
    display: inline;
  }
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
}

/* The button goes below the text when that would become too narrow beside it */
.map-status-line__plate > output {
  flex: 1 1 9em;
}

.map-status-line__plate > button {
  margin-inline-start: auto;
}

/* Low, as it stays over the map and has to fit above the slider */
.map-status-line__run {
  justify-content: center;
  row-gap: 0;
  margin-bottom: 8px;
  padding-block: 1px;
}

.map-status-line__run.map-status-line__run--out {
  position: absolute;
  inset-inline: 0;
  width: fit-content;
  margin-inline: auto;
  visibility: hidden;
}

.map-status-line__plate--failed {
  border-color: var(--ui-error);
  border-inline-start-width: 4px;
}
</style>
