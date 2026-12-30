<template>
  <!-- What the slider says about its time. The date and the data are also in
       text below it; the marks only say it in place -->
  <span ref="rail" class="slider-rail">
    <span
      v-if="tintFrom !== undefined"
      class="slider-rail__future"
      data-testid="rail-future"
      :style="{ insetInlineStart: percentage(tintFrom) }"
    />
    <span
      v-for="part in outside"
      :key="part.id"
      class="slider-rail__outside"
      :data-testid="`rail-outside-${part.id}`"
      :style="{
        insetInlineStart: percentage(part.from),
        width: percentage(part.to - part.from),
      }"
    />
    <span
      v-if="loop"
      class="slider-rail__loop"
      data-testid="rail-loop"
      :style="{
        insetInlineStart: percentage(loop.start),
        width: percentage(loop.end - loop.start),
      }"
    />
    <span
      v-for="mark in lines"
      :key="mark.id"
      class="slider-rail__line"
      :class="`slider-rail__line--${mark.id}`"
      :style="{ insetInlineStart: percentage(mark.position) }"
    />
    <component
      :is="isToggle(label.id) ? 'button' : 'span'"
      v-for="label in shownLabels"
      :key="label.id"
      :type="isToggle(label.id) ? 'button' : undefined"
      :aria-label="
        isToggle(label.id) ? t('timeControl.repeatWhole') : undefined
      "
      :aria-pressed="isToggle(label.id) ? isWholeRepeated : undefined"
      class="slider-rail__label"
      :class="`slider-rail__label--${label.id}`"
      :data-testid="`rail-${label.id}`"
      :style="{ insetInlineStart: `${label.left}px` }"
      @click="isToggle(label.id) && emit('toggleLoop')"
      >{{ label.text }}</component
    >
  </span>
</template>

<script setup lang="ts">
/**
 * Now, the start of the forecast run and the part that plays by itself, on the
 * rail of the time slider. Placed by step: the slider draws its dates with
 * equal spacing.
 */
import { computed, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import {
  getStepPosition,
  placeRailLabels,
  type LoopRange,
} from '@/lib/time/rail'
import { formatDuration } from '@/lib/time/duration'
import type { OutputTimes } from '@/lib/runs/shownRun'

interface Props {
  dates: Date[]
  now: Date
  /** The start of the forecast run, T0 */
  runStart?: Date
  /** The first and last time that the run has made */
  output?: OutputTimes
  loop?: LoopRange
  /** The length of the loop is a button for what repeats */
  canToggleLoop?: boolean
  isWholeRepeated?: boolean
}
const props = defineProps<Props>()
const emit = defineEmits<{ toggleLoop: [] }>()
const { t } = useI18n()

const isToggle = (id: string) => id === 'loop-length' && props.canToggleLoop

const { width } = useElementSize(useTemplateRef('rail'))
const maxIndex = computed(() => Math.max(props.dates.length - 1, 1))

const percentage = (position: number) => `${(position / maxIndex.value) * 100}%`
const toPixels = (position: number) => (position / maxIndex.value) * width.value

const nowPosition = computed(() => getStepPosition(props.dates, props.now))
const isNowPast = computed(() => {
  const last = props.dates.at(-1)
  return !!last && props.now > last
})
const runStartPosition = computed(() =>
  props.runStart ? getStepPosition(props.dates, props.runStart) : undefined,
)
const isRunBefore = computed(() => {
  const first = props.dates[0]
  return !!props.runStart && !!first && props.runStart < first
})
/** After now; all of it when every date is still to come */
const tintFrom = computed(() => {
  if (nowPosition.value !== undefined) return nowPosition.value
  return props.dates[0] && props.now < props.dates[0] ? 0 : undefined
})

/** The dates that the run has nothing for; they can still be chosen */
const outside = computed(() => {
  const { start, end } = props.output ?? {}
  const [first, last] = [props.dates[0], props.dates.at(-1)]
  if (!first || !last) return []
  const parts: { id: string; from: number; to: number }[] = []
  if (start && first < start) {
    const to = getStepPosition(props.dates, start) ?? maxIndex.value
    parts.push({ id: 'before', from: 0, to })
  }
  if (end && last > end) {
    const from = getStepPosition(props.dates, end) ?? 0
    parts.push({ id: 'after', from, to: maxIndex.value })
  }
  return parts
})

const lines = computed(() =>
  [
    { id: 'run', position: runStartPosition.value },
    { id: 'now', position: nowPosition.value },
  ].filter(
    (mark): mark is { id: string; position: number } =>
      mark.position !== undefined,
  ),
)

/** Of the label font, to keep labels apart */
const CHARACTER_PX = 8
const GAP_PX = 4

const shownLabels = computed(() => {
  if (width.value === 0) return []
  const label = (id: string, text: string) => ({
    id,
    text,
    width: text.length * CHARACTER_PX + GAP_PX,
  })
  /** Right of its line, or left of it */
  const atLine = (position: number, size: number, isLeftFirst: boolean) => {
    const x = toPixels(position)
    const sides = [x + 1, x - size - 1]
    return isLeftFirst ? sides.reverse() : sides
  }

  const labels: (ReturnType<typeof label> & { lefts: number[] })[] = []
  const now = nowPosition.value
  const run = runStartPosition.value
  if (now !== undefined) {
    const item = label('now', t('timeControl.nowMark'))
    const isBeforeRun = run !== undefined && now < run
    labels.push({ ...item, lefts: atLine(now, item.width, isBeforeRun) })
  } else if (isNowPast.value) {
    const item = label('now', `${t('timeControl.nowMark')} →`)
    labels.push({ ...item, lefts: [width.value - item.width] })
  }
  if (run !== undefined) {
    const item = label('run', 'T0')
    const isBeforeNow = now !== undefined && run <= now
    // Left of its line when it is close before now
    const isClose = isBeforeNow && toPixels(now - run) < item.width + GAP_PX
    labels.push({ ...item, lefts: atLine(run, item.width, isClose) })
  } else if (isRunBefore.value) {
    // Before the first step, which is not where it was
    const item = label('run', '← T0')
    labels.push({ ...item, lefts: [0] })
  }
  if (props.loop) {
    const { start, end } = props.loop
    const length = props.dates[end].getTime() - props.dates[start].getTime()
    const item = label('loop-length', `↻ ${formatDuration(length)}`)
    labels.push({
      ...item,
      lefts: [
        toPixels(end) - item.width,
        toPixels(start),
        (toPixels(start) + toPixels(end) - item.width) / 2,
        toPixels(start) - item.width,
        // Left of another label near the end, such as that of now
        ...labels.flatMap(({ lefts }) =>
          lefts.map((left) => left - item.width - 1),
        ),
      ],
    })
  }
  const placed = placeRailLabels(labels, width.value)
  return labels
    .filter(({ id }) => placed[id] !== undefined)
    .map(({ id, text }) => ({ id, text, left: placed[id] }))
})
</script>

<style scoped>
/* Over the track and the row of labels above it. The track is the lowest
   18px, with its middle 9px from the bottom. */
.slider-rail {
  position: absolute;
  top: 0;
  height: calc(var(--datetime-slider-rail-height) + 18px);
  inset-inline: var(--datetime-slider-inline-padding);
  pointer-events: none;
}

.slider-rail > * {
  position: absolute;
}

.slider-rail__future {
  inset-inline-end: 0;
  top: var(--datetime-slider-rail-height);
  height: 18px;
  background-color: color-mix(in srgb, var(--ui-primary) 14%, transparent);
}

/* Grey over the track, also over the tint of what is still to come */
.slider-rail__outside {
  top: var(--datetime-slider-rail-height);
  height: 18px;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--ui-contrast) 45%, transparent) 0 2px,
    color-mix(in srgb, var(--ui-contrast) 20%, transparent) 2px 5px
  );
}

.slider-rail__loop {
  top: calc(var(--datetime-slider-rail-height) - 1px);
  height: 4px;
  border: 1px solid var(--ui-muted);
  border-bottom: 0;
  box-sizing: border-box;
}

.slider-rail__line {
  top: 2px;
  bottom: 4px;
  margin-inline-start: -1px;
  border-inline-start: 2px solid var(--ui-primary);
}

.slider-rail__line--run {
  border-inline-start: 2px dashed var(--ui-muted);
}

.slider-rail__label {
  top: 0;
  padding-inline: 2px;
  font-size: 12px;
  font-weight: 600;
  line-height: 14px;
  white-space: nowrap;
}

button.slider-rail__label {
  border: 0;
  background: none;
  font-family: inherit;
  text-decoration: underline;
  cursor: pointer;
  pointer-events: auto;
}

/* Over the touch area of the slider, which has the row of the labels too */
.slider-rail:has(button) {
  z-index: 1;
}

/* A larger target than the small label, up into the free space */
button.slider-rail__label::before {
  content: '';
  position: absolute;
  inset: auto -10px 0;
  height: max(30px, var(--ui-target-size));
}

button.slider-rail__label:focus-visible {
  outline: 2px solid var(--ui-ring);
}

.slider-rail__label--now {
  color: var(--ui-primary);
}

.slider-rail__label--run,
.slider-rail__label--loop-length {
  color: var(--ui-muted);
}
</style>
