<template>
  <section
    class="threshold-key"
    :class="{
      'threshold-key--folded': isFolded,
      'threshold-key--picture': isPicture,
      'threshold-key--named': hasNamesInLine,
    }"
    :aria-label="t('thresholds.keyTitle')"
    :style="{ maxWidth: `${maxWidth}px` }"
    @keydown="onKeydown"
  >
    <header v-if="!isFolded" class="threshold-key__header">
      <p class="threshold-key__title" :title="missingNames">
        {{ t('thresholds.keyTitle') }}
      </p>
      <UiIconButton
        v-if="!isPicture"
        ref="toggleButton"
        icon="mdi-chevron-down"
        size="sm"
        :label="t('thresholds.foldKey')"
        aria-expanded="true"
        @click="toggle(true)"
      />
    </header>
    <!-- The buttons of the overview, so a pressed one looks the same -->
    <component
      :is="hasButtons ? UiChipGroup : 'ul'"
      v-bind="hasButtons ? groupProps : undefined"
      ref="list"
      class="threshold-key__levels"
      :style="isFolded || isPicture ? undefined : { maxHeight }"
      :tabindex="!hasButtons && isScrolling ? 0 : undefined"
    >
      <component
        :is="hasButtons ? 'div' : 'li'"
        v-for="level in shown"
        :key="level.id"
        class="threshold-key__level"
      >
        <component
          :is="hasButtons && level.isListed ? UiChip : 'span'"
          v-bind="buttonProps(level)"
          class="threshold-key__entry"
        >
          <!-- The line has no name for those who cannot see the icon -->
          <span v-if="!hasButtons && !hasName(level)" class="tw:sr-only">{{
            labelOf(level)
          }}</span>
          <ThresholdLevelMark
            v-for="mark in isPicture
              ? level.marks
              : level.marks.slice(0, MAX_MARKS)"
            :key="mark.icon ?? ''"
            :icon="mark.icon"
          />
          <span
            v-if="!isPicture && level.marks.length > MAX_MARKS"
            class="threshold-key__more-marks"
            aria-hidden="true"
            :data-more="`+${level.marks.length - MAX_MARKS}`"
          />
          <span
            v-if="hasName(level)"
            class="threshold-key__name legend-label"
            :style="nameStyle"
            :title="hasButtons ? undefined : nameOf(level)"
            >{{ nameOf(level) }}</span
          >
          <template v-if="level.count !== undefined">
            <span
              v-if="hasName(level) && !hasNamesInLine"
              class="legend-label"
              aria-hidden="true"
              >·</span
            >
            <span v-if="isPicture" class="legend-label"
              >{{ level.count }} {{ unitOf(level.count) }}</span
            >
            <!-- With the unit drawn by CSS, as in the overview: the name of
                 the button says it in full -->
            <span
              v-else
              class="threshold-key__count"
              :aria-hidden="!hasButtons && !hasName(level) ? true : undefined"
              :data-unit="hasNamesInLine ? undefined : unitOf(level.count)"
              >{{ level.count }}</span
            >
          </template>
          <UiIcon
            v-if="hasHidden(level)"
            name="mdi-eye-off-outline"
            size="sm"
            :label="hasButtons ? undefined : t('thresholds.someHidden')"
          />
        </component>
      </component>
    </component>
    <button
      v-if="isFolded"
      ref="more"
      type="button"
      class="threshold-key__more"
      aria-expanded="false"
      :aria-label="moreLabel"
      :title="t('thresholds.unfoldKey')"
      @click="toggle(false)"
    >
      <template v-if="rest > 0">+{{ rest }}</template>
      <UiIcon name="mdi-chevron-up" size="sm" />
    </button>
    <!-- Measures the font and the height of an entry -->
    <span ref="probe" class="threshold-key__probe" aria-hidden="true"
      >0000</span
    >
  </section>
</template>

<script setup lang="ts">
/**
 * Explains the threshold icons on the map: each level that is crossed, with its
 * icon, name and number of locations. It is a list, or one line of icons where
 * there is little room, or two lines with the names in a low window. Where the map follows the level filter a level is a
 * button, the same as in the thresholds overview.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiChipGroup from '@/components/ui/chip/UiChipGroup.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import ThresholdLevelMark from '@/components/thresholds/ThresholdLevelMark.vue'
import { countLevelsInLine } from '@/lib/legend/keyLayout'
import { textMeasurer } from '@/lib/legend/measureText'
import type { ThresholdKeyLevel } from '@/lib/thresholds/thresholdKey'
import { useLevelTexts } from '@/services/useLevelTexts'

interface Props {
  /** The crossed levels, highest first */
  levels: ThresholdKeyLevel[]
  /** Whether a level can be selected here */
  canSelect?: boolean
  hiddenKinds?: string[]
  isFolded: boolean
  /** The line has the names as well, and a second line when they need it */
  hasNames?: boolean
  /** For a picture: all levels with their names, and nothing to press */
  isPicture?: boolean
  /** In px, for the whole key */
  maxWidth: number
  /** In px, for the list of levels */
  maxListHeight: number
}

const props = withDefaults(defineProps<Props>(), {
  hiddenKinds: () => [],
})
const selected = defineModel<string[]>('selected', { default: () => [] })
const emit = defineEmits<{
  fold: [isFolded: boolean]
  /** Height of one level in the list, which follows the density */
  measured: [row: number]
}>()

const { t } = useI18n()
const { nameOf, labelOf, unitOf } = useLevelTexts()

const MAX_MARKS = 3
/** Of an entry: its padding and border, and the room between its parts */
const ENTRY_PADDING = 18
const ENTRY_GAP = 4
const MARK = 16
/** Of the button for the rest, "+12" with an arrow */
const MORE = 52
/** Of that button when there is no rest */
const ARROW = 24
const LINE_GAP = 4
const LINE_PADDING = 16

const hasButtons = computed(() => !!props.canSelect && !props.isPicture)
const groupProps = computed(() => ({
  modelValue: selected.value,
  'onUpdate:modelValue': (ids: unknown) => (selected.value = ids as string[]),
  multiple: true,
  column: true,
  orientation: props.isFolded ? 'horizontal' : 'vertical',
  'aria-label': t('thresholds.keyTitle'),
}))

const missingNames = computed(() =>
  props.levels.some(({ name }) => !name)
    ? t('thresholds.namesNotAvailable')
    : undefined,
)

function hasHidden(level: ThresholdKeyLevel): boolean {
  return level.marks.some(({ kindIds }) =>
    kindIds.some((id) => props.hiddenKinds.includes(id)),
  )
}

const hasNamesInLine = computed(() => props.isFolded && props.hasNames)
/** In the line only where its icon does not say which level it is */
function hasName(level: ThresholdKeyLevel): boolean {
  if (!props.isFolded || props.hasNames) return true
  if (level.count === undefined) return true
  const icons = new Set(level.marks.map(({ icon }) => icon))
  return (
    icons.has(undefined) ||
    props.levels.some(
      (other) =>
        other !== level && other.marks.some(({ icon }) => icons.has(icon)),
    )
  )
}

function buttonProps(level: ThresholdKeyLevel) {
  const parts = [labelOf(level)]
  if (hasHidden(level)) parts.push(t('thresholds.someHidden'))
  const label = parts.join(', ')
  if (!hasButtons.value) {
    return hasName(level) ? {} : { title: label }
  }
  const title = `${nameOf(level)}. ${t('thresholds.levelHint')}`
  if (!level.isListed) return { title: label }
  return { value: level.id, square: true, 'aria-label': label, title }
}

// How many fit in the line

const probe = useTemplateRef<HTMLElement>('probe')
const { width: probeWidth, height: probeHeight } = useElementSize(probe)
const measure = computed(() =>
  textMeasurer(probeWidth.value ? probe.value! : undefined),
)
/** Of each level in the line, with names of at most so many digits wide */
function getLineWidths(nameLimit: number): number[] {
  return props.levels.map((level) => {
    const marks = Math.min(level.marks.length, MAX_MARKS)
    const parts = Array.from({ length: marks }, () => MARK)
    const hiddenMarks = level.marks.length - marks
    if (hiddenMarks > 0) parts.push(measure.value(`+${hiddenMarks}`))
    // As it is cut off by the style
    if (hasName(level)) {
      const limit = nameLimit * measure.value('0')
      parts.push(Math.min(measure.value(nameOf(level)), limit))
      if (level.count !== undefined && !hasNamesInLine.value) {
        parts.push(measure.value('·'))
      }
    }
    if (level.count !== undefined) {
      const unit = hasNamesInLine.value ? '' : ` ${unitOf(level.count)}`
      parts.push(measure.value(`${level.count}${unit}`))
    }
    if (hasHidden(level)) parts.push(MARK)
    if (selected.value.includes(level.id)) parts.push(MARK)
    const width = parts.reduce((sum, part) => sum + part + ENTRY_GAP, 0)
    return Math.ceil(width) + ENTRY_PADDING
  })
}
/** Names are cut off when that brings more levels in view, but not further */
const SHORTEST_NAME = 20
const NAME_LIMITS = [Infinity, 32, 28, 24, SHORTEST_NAME]
const line = computed(() => {
  const available = props.maxWidth - LINE_PADDING
  const total = props.levels.length
  if (!props.hasNames) {
    const widths = getLineWidths(SHORTEST_NAME)
    const count = countLevelsInLine(widths, LINE_GAP, MORE, available)
    return { count, nameLimit: SHORTEST_NAME }
  }
  // The gap after the last part of an entry is not there
  const count = (nameLimit: number, more: number) =>
    countLevelsInLine(
      getLineWidths(nameLimit).map((width) => width - ENTRY_GAP),
      LINE_GAP,
      more,
      available,
      2,
    )
  const nameLimit = NAME_LIMITS.find((limit) => count(limit, ARROW) === total)
  if (nameLimit !== undefined) return { count: total, nameLimit }
  const more = ARROW + Math.ceil(measure.value(`+${total}`))
  return { count: count(SHORTEST_NAME, more), nameLimit: SHORTEST_NAME }
})
const nameStyle = computed(() => {
  if (!hasNamesInLine.value) return undefined
  const { nameLimit } = line.value
  return { maxWidth: nameLimit === Infinity ? '100%' : `${nameLimit}ch` }
})
const shown = computed(() =>
  props.isFolded ? props.levels.slice(0, line.value.count) : props.levels,
)
const rest = computed(() => props.levels.length - shown.value.length)
const moreLabel = computed(() =>
  rest.value > 0
    ? `+${rest.value}, ${t('thresholds.unfoldKey')}`
    : t('thresholds.unfoldKey'),
)

watch(probeHeight, (height) => emit('measured', height), { immediate: true })

const list = useTemplateRef<HTMLElement | { $el: HTMLElement }>('list')
const maxHeight = computed(() => `${props.maxListHeight}px`)
const isScrolling = ref(false)
watch(
  [() => props.maxListHeight, () => props.levels, () => props.isFolded],
  () => {
    const element =
      list.value && ('$el' in list.value ? list.value.$el : list.value)
    isScrolling.value =
      !props.isFolded &&
      !!element &&
      element.scrollHeight > element.clientHeight + 1
  },
  { flush: 'post' },
)

// The button that is pressed goes; the focus goes to the one in its place

const more = useTemplateRef<HTMLElement>('more')
const toggleButton = useTemplateRef<{ $el: HTMLElement }>('toggleButton')
async function toggle(isFolded: boolean) {
  emit('fold', isFolded)
  await nextTick()
  const button = props.isFolded ? more.value : toggleButton.value?.$el
  button?.focus()
}

/** Keys that move in the key must not reach the shortcuts of the map */
function onKeydown(event: KeyboardEvent): void {
  if (/^(Arrow|Page|Home|End|Enter| $)/.test(event.key)) event.stopPropagation()
}
</script>

<style scoped>
.threshold-key {
  position: relative;
  box-sizing: border-box;
  padding-inline: 6px;
}

.threshold-key--folded {
  display: flex;
  align-items: center;
  gap: 4px;
  /* The plate cuts off what is outside it, also of a touch target */
  min-height: var(--ui-target-size);
}

.threshold-key__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  /* With touch the target of the button stays inside the plate */
  padding-block-start: min(1px, var(--ui-target-size));
  padding-inline-start: 2px;
}

.threshold-key__title {
  margin: 0;
  font-weight: 500;
}

.threshold-key__levels {
  display: flex;
  flex-flow: column nowrap;
  align-items: flex-start;
  /* The targets of touch are higher than the buttons, and do not overlap */
  gap: max(2px, calc(var(--ui-target-size) - var(--ui-chip-height)));
  margin: 0;
  padding: max(2px, calc((var(--ui-target-size) - var(--ui-chip-height)) / 2))
    2px;
  overflow: hidden auto;
  overscroll-behavior: contain;
  list-style: none;
}

.threshold-key--folded .threshold-key__levels {
  flex-flow: row nowrap;
  gap: 4px;
  padding: 2px;
  overflow: visible;
}

.threshold-key--named .threshold-key__levels {
  flex-wrap: wrap;
  min-width: 0;
  /* A row that is a touch target has room enough */
  padding-block: clamp(
    0px,
    calc(var(--ui-chip-height) + 4px - var(--ui-target-size)),
    2px
  );
}

/* The targets of touch are higher than the buttons, and do not overlap */
.threshold-key--named .threshold-key__level {
  min-height: var(--ui-target-size);
  align-items: center;
}

.threshold-key__level {
  display: flex;
  flex: none;
  max-width: 100%;
}

.threshold-key__entry {
  gap: 4px;
  max-width: 100%;
  padding-inline: 8px;
}

span.threshold-key__entry:not([data-name]) {
  display: inline-flex;
  align-items: center;
  min-height: var(--ui-chip-height);
  padding-inline: 2px;
  font-size: calc(var(--ui-font-size) - 0.125rem);
  line-height: 1.2;
}

.threshold-key__name {
  max-width: 20ch;
  /* Room for what is below the line, which is cut off with the overflow */
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.threshold-key__count {
  flex: none;
  white-space: nowrap;
}

.threshold-key__more-marks::after {
  content: attr(data-more);
}

.threshold-key__count[data-unit]::after {
  content: ' ' attr(data-unit);
}

.threshold-key--picture .threshold-key__name {
  max-width: none;
  overflow: visible;
  white-space: normal;
}

.threshold-key__more {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  height: var(--ui-chip-height);
  min-width: 24px;
  padding: 0 4px;
  border: 0;
  border-radius: var(--ui-radius-control);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: calc(var(--ui-font-size) - 0.125rem);
  cursor: pointer;
}

.threshold-key__more::before {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100%;
  min-width: var(--ui-target-size);
  height: 100%;
  min-height: var(--ui-target-size);
  content: '';
  transform: translate(-50%, -50%);
}

@media (hover: hover) {
  .threshold-key__more:hover {
    background-color: var(--ui-hover);
  }
}

.threshold-key__more:focus-visible,
.threshold-key__levels:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: calc(-1 * var(--ui-ring-width));
}

.threshold-key__probe {
  position: absolute;
  top: 0;
  left: 0;
  height: max(calc(var(--ui-chip-height) + 2px), var(--ui-target-size));
  visibility: hidden;
  font-size: calc(var(--ui-font-size) - 0.125rem);
}
</style>
