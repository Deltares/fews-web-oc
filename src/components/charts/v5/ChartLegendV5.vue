<template>
  <div
    v-if="legend.items.length > 0 && maxRows > 0"
    ref="root"
    :inert="roomOnly"
    :aria-hidden="roomOnly || undefined"
    :class="[
      roomOnly ? 'tw:invisible' : 'chart-legend',
      overlay
        ? 'overlay tw:border tw:border-solid tw:border-(--ui-border) tw:bg-surface tw:rounded-control'
        : 'tw:relative tw:px-2 tw:py-0.5',
      timeBeside ? 'tw:relative tw:flex tw:items-start tw:gap-2' : '',
      isTitleBeside ? 'tw:flex tw:items-center tw:gap-2' : '',
    ]"
    :style="cornerWidth ? { paddingInlineEnd: `${cornerWidth}px` } : undefined"
  >
    <div
      v-if="legend.title && !collapsed"
      class="tw:flex tw:min-w-0 tw:whitespace-pre tw:font-bold tw:leading-normal"
      :class="{
        'chart-legend-title': !roomOnly,
        'tw:px-2': overlay,
        'tw:shrink-0': isTitleBeside && !kept,
      }"
      :title="legend.title"
    >
      <span class="tw:truncate">{{ title.start }}</span
      ><span v-if="title.end" class="tw:shrink-0">{{ ` ${title.end}` }}</span
      ><span
        v-if="titleTime"
        class="tw:shrink-0 tw:ps-2 tw:font-normal tw:tabular-nums tw:text-muted"
        data-legend-time
        >{{ titleTime }}</span
      >
    </div>
    <UiToolbarItems
      ref="list"
      :label="legend.title ?? t('charts.legend')"
      :orientation="overlay ? 'vertical' : 'horizontal'"
      class="tw:flex! tw:min-w-0 tw:gap-1!"
      :class="[
        overlay ? 'tw:items-start! tw:gap-0!' : 'tw:flex-wrap tw:content-start',
        timeBeside || isTitleBeside ? 'tw:flex-1' : '',
      ]"
      :style="keptStyle"
    >
      <ChartLegendEntry
        v-for="item in shownItems"
        :key="item.id"
        v-bind="{
          ...entryProps(item),
          ...(overlay ? cutOnPlot(item) : shortened.get(item.id)),
          ...now.shown.value.get(item.id),
        }"
        :overlay="overlay"
        :measured="roomOnly"
        @toggle="emit('toggle', item.id)"
        @isolate="emit('isolate', item.id)"
      />
      <span
        v-if="hasMore && roomOnly"
        :class="buttonClasses('outlined', { size: 'sm' })"
        >+{{ hiddenCount }}</span
      >
      <UiPopover
        v-else-if="hasMore"
        v-model:open="open"
        :label="legend.title ?? t('charts.legend')"
        max-width="32rem"
        persistent
      >
        <template #activator="{ props: trigger }">
          <UiToolbarButton
            v-if="collapsed"
            v-bind="trigger"
            size="sm"
            prepend-icon="mdi-format-list-bulleted"
            data-legend-more
          >
            {{ t('charts.legend') }}
            <span class="tw:text-muted tw:tabular-nums">{{ countLabel }}</span>
          </UiToolbarButton>
          <UiToolbarButton
            v-else-if="hiddenCount === 0"
            v-bind="trigger"
            size="sm"
            variant="outlined"
            icon="mdi-format-list-bulleted"
            :label="
              hasLevels
                ? t('charts.showSeriesAndThresholds')
                : t('charts.showAllSeries')
            "
            data-legend-more
          />
          <UiToolbarButton
            v-else
            v-bind="trigger"
            size="sm"
            variant="outlined"
            :aria-label="t('charts.moreSeries', { count: hiddenCount })"
            data-legend-more
            >+{{ hiddenCount }}</UiToolbarButton
          >
        </template>
        <ChartLegendList
          :items="legend.items"
          :values="values ?? now.all.value"
          :time-text="timeText"
          :touch="isTouch"
          :get-level-report="hasLevels ? getLevelReport : undefined"
          @toggle="emit('toggle', $event)"
          @isolate="emit('isolate', $event)"
        />
      </UiPopover>
    </UiToolbarItems>
    <!-- Without a title the time is on the row of the first entries, or on that
         of the button in a legend on the plot -->
    <span
      v-if="timeBeside"
      class="tw:shrink-0 tw:text-muted tw:leading-(--ui-control-height-sm)"
      :class="{
        'tw:pe-2': overlay,
        'tw:absolute tw:end-0 tw:bottom-0': overlay && hasMore,
      }"
      data-legend-time
      >{{ shownReadingText }}</span
    >
    <!-- The entries that are not shown whole, only to know how wide they are -->
    <div v-if="!overlay" ref="measure" class="measure" aria-hidden="true">
      <ChartLegendEntry
        v-for="item in measuredItems"
        :key="item.id"
        v-bind="entryProps(item)"
        measured
      />
      <ChartLegendEntry
        v-for="{ key, item, entry } in now.sizes.value"
        :key="key"
        v-bind="{ ...entryProps(item), ...entry }"
        measured
        :data-legend-entry="key"
      />
      <span
        v-if="nowValues && legend.title"
        class="tw:whitespace-pre tw:font-bold"
        data-legend-now-size
        >{{ legend.title
        }}<span class="tw:ps-2 tw:font-normal">{{
          t('charts.now')
        }}</span></span
      >
      <span
        :class="buttonClasses('outlined', { size: 'sm' })"
        data-legend-more-size
        >+{{ legend.items.length }}</span
      >
      <span
        v-if="nowValues"
        :class="buttonClasses('outlined', { size: 'sm', icon: true })"
        data-legend-list-size
      />
      <span
        v-if="titleBeside && legend.title"
        class="tw:whitespace-pre tw:font-bold"
        data-legend-title-size
        >{{ legend.title
        }}<span
          v-if="readingText"
          class="tw:ps-2 tw:font-normal tw:tabular-nums"
          data-legend-time-size
          >{{ readingText }}</span
        ></span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The legend of a chart: the shared part of the names as title, and as many
 * whole entries as there is room for. The others are in a popover with all
 * series. Over the plot it is a list, or a button when that would be too high.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { buttonClasses } from '@/components/ui/button/variants'
import { UiPopover } from '@/components/ui/popover'
import { UiToolbarButton, UiToolbarItems } from '@/components/ui/toolbar'
import {
  fitEntries,
  shortenAtWord,
  shortenUnit,
  splitName,
  type ChartLegendModel,
  type LegendItem,
} from '@/lib/charts/v5/legend'
import type { LegendValue, ValueRoom } from '@/lib/charts/v5/legendValues'
import type { LevelReport } from '@/lib/charts/v5/levelReport'
import type { NowValue } from '@/lib/charts/v5/useNowValues'
import { useInputModality } from '@/services/useBreakpoints'
import { useDensity } from '@/services/useDensity'
import { getWidth } from '../fittedButton'
import ChartLegendEntry from './ChartLegendEntry.vue'
import ChartLegendList from './ChartLegendList.vue'
import { useLegendNow } from './useLegendNow'

const props = defineProps<{
  legend: ChartLegendModel
  /** At the selected time; undefined without one */
  values?: Map<string, LegendValue>
  /** Without a chosen time: what each item has now, shown where there is room */
  nowValues?: Map<string, NowValue>
  /** The room for the widest value of each item */
  valueRooms: Map<string, ValueRoom>
  /** Keeps room for the values in the entries, as the plot has none */
  reserveValues?: boolean
  /** Whether the selected time is in view; else that room is empty */
  showValues?: boolean
  /** What the values are of */
  timeText?: string
  /** The values are of a place that is read with a finger, for a short time */
  reading?: boolean
  /** The finger is in this plot, which has the tooltip; a linked one has not */
  hasTooltip?: boolean
  /** Which time that is, when the plot has another one as well */
  readingText?: string
  maxRows: number
  /** Changes with the width of the legend */
  width: number
  /** On the plot instead of next to it */
  overlay?: boolean
  /** Only a button, over a plot without room for the entries */
  collapsed?: boolean
  /**
   * The title and one row of entries share a row when the title and at least
   * the first entry fit in it, whole
   */
  titleBeside?: boolean
  /** The width of the buttons in the corner that it leaves room for */
  cornerWidth?: number
  /** Not to be seen or used, only as high as the legend with these items */
  roomOnly?: boolean
  /** When the series are above the levels; only called for an open list */
  getLevelReport?: () => LevelReport | undefined
}>()

const emit = defineEmits<{
  toggle: [id: string]
  isolate: [id: string]
  /**
   * On the plot, the names have no room next to the values of a finger, which
   * are then only in the tooltip
   */
  crowded: [isCrowded: boolean]
}>()

const { t } = useI18n()
const { name: density, isTouch: isTouchDensity } = useDensity()
const { coarsePointer } = useInputModality()

const root = useTemplateRef<HTMLElement>('root')
const measure = useTemplateRef<HTMLElement>('measure')
const open = ref(false)
const fitting = ref({ count: Infinity, pinned: 0 })
const isTitleBeside = ref(false)
/** For the entries with a name that is longer than a row */
const shortened = ref(
  new Map<
    string,
    { maxWidth: number; shortened?: string; isCutAtEnd?: boolean }
  >(),
)

/** On the plot, the names have no room next to the values of a finger */
const isCrowded = ref(false)
/** Then the entries are as without a finger, and the tooltip has the values */
const hidesValues = computed(() => isCrowded.value && !!props.hasTooltip)
const shownReadingText = computed(() =>
  hidesValues.value ? undefined : props.readingText,
)

const isTouch = computed(() => isTouchDensity.value || coarsePointer.value)
/** Without an Alt key the popover is the way to show only one series */
const hasLevels = computed(() => props.legend.items.some((item) => item.levels))
/** Also the only place with the levels of the thresholds */
const alwaysMore = computed(
  () =>
    hasLevels.value ||
    (isTouch.value &&
      props.legend.items.filter((item) => item.interactive).length > 1),
)
const shownItems = computed(() => {
  const { items } = props.legend
  if (props.overlay) return props.collapsed ? [] : items
  const { count, pinned } = fitting.value
  return items.filter(
    (_, index) => index < count || index >= items.length - pinned,
  )
})
/** On the button for the legend there is no room for it; its list has it */
const timeBeside = computed(
  () =>
    !!shownReadingText.value &&
    props.legend.title === undefined &&
    !props.collapsed,
)
/** Changes only when other entries are shown */
const shownIds = computed(() =>
  JSON.stringify(shownItems.value.map(({ id }) => id)),
)
const measuredItems = computed(() =>
  props.legend.items.filter(
    (item) =>
      !shownItems.value.includes(item) ||
      shortened.value.has(item.id) ||
      props.nowValues?.has(item.id),
  ),
)
const hiddenCount = computed(
  () => props.legend.items.length - shownItems.value.length,
)
const hasMore = computed(() => hiddenCount.value > 0 || alwaysMore.value)
const title = computed(() => splitName(props.legend.title ?? ''))
const countLabel = computed(() => {
  const total = props.legend.items.length
  const visible = props.legend.items.filter((item) => !item.hidden).length
  return visible === total ? `${total}` : `${visible}/${total}`
})
function getRoom(item: LegendItem, unit: string): ValueRoom | undefined {
  const room = props.valueRooms.get(item.id) ?? []
  if (!props.reserveValues || room.length === 0) return undefined
  return unit ? [...room, [` ${unit}`]] : room
}

function entryProps(item: LegendItem) {
  // The title has the unit when there is one
  const unit = props.legend.title === undefined ? item.unit : ''
  const shortUnit = shortenUnit(unit, props.width)
  const hasValue = props.showValues && !hidesValues.value
  return {
    item,
    value: hasValue ? props.values?.get(item.id) : undefined,
    unit,
    shortUnit,
    room: hidesValues.value ? undefined : getRoom(item, shortUnit),
  }
}

const now = useLegendNow({
  items: () => props.legend.items,
  values: () => props.nowValues,
  getUnits: entryProps,
})
const titleTime = computed(
  () =>
    shownReadingText.value ??
    (now.isInTitle.value ? t('charts.now') : undefined),
)

/** An end that another entry has as well does not tell them apart */
function sharesEnd({ id, shortName }: LegendItem) {
  const { end } = splitName(shortName)
  return (
    !!end &&
    props.legend.items.some(
      (other) => other.id !== id && splitName(other.shortName).end === end,
    )
  )
}

/**
 * On the plot the values take room from the names. Then the names that end
 * alike are cut off at their end, so that their starts stay; without a tooltip
 * to take the values, all names when there is no room for them.
 */
function cutOnPlot(item: LegendItem) {
  const hasRoomForValues = props.reserveValues && !hidesValues.value
  return {
    isCutAtEnd: hasRoomForValues && (isCrowded.value || sharesEnd(item)),
  }
}

/** To the same series, else to the button for all series, else to any entry */
function restoreFocus(id?: string) {
  const list = root.value?.querySelector('[role="toolbar"]')
  if (!list) return
  const entries = [...list.querySelectorAll<HTMLElement>('[data-legend-entry]')]
  const candidates = [
    entries.find((entry) => entry.dataset.legendEntry === id),
    list.querySelector<HTMLElement>('[data-legend-more]'),
    ...entries,
  ]
  for (const candidate of candidates) {
    // An entry that cannot be used does not take the focus
    if (document.activeElement !== document.body) return
    candidate?.focus({ preventScroll: true })
  }
}

// Before the update, as an element that is removed has lost its focus after it
watch(
  [shownIds, hasMore, () => props.collapsed],
  async () => {
    const active = document.activeElement
    // The popover is in this element too
    const hadFocus = !!root.value?.contains(active)
    const { legendEntry, legendItem } =
      active?.closest<HTMLElement>('[data-legend-entry], [data-legend-item]')
        ?.dataset ?? {}
    // Else it opens by itself when there is a button again
    if (!hasMore.value) open.value = false
    if (!hadFocus) return
    await nextTick()
    restoreFocus(legendEntry ?? legendItem)
  },
  { flush: 'pre' },
)

const canvas = document.createElement('canvas').getContext('2d')

/** The parts of an entry that decide how much of its name fits */
function measureName(entry: HTMLElement) {
  const name = entry.querySelector<HTMLElement>('[data-legend-name]')!
  // The name with its end is in the parent of its start
  const whole = name.parentElement!
  if (canvas) {
    const { font, letterSpacing } = getComputedStyle(name)
    canvas.font = font
    canvas.letterSpacing = letterSpacing === 'normal' ? '0px' : letterSpacing
  }
  return {
    name,
    whole: whole.textContent,
    end: name.nextElementSibling?.textContent,
    besideName: getWidth(entry) - getWidth(whole),
    measureText: (part: string) => canvas?.measureText(part).width ?? 0,
  }
}

/**
 * The least width of a shortened entry: room for its value, and for the first
 * letters of its name, as "No…"
 */
function getMinWidth(entry: HTMLElement) {
  const { whole, besideName, measureText } = measureName(entry)
  // Not rounded up: a part of a pixel more can take an entry off its row
  const firstLetters = measureText(`${whole.slice(0, 2)}…`)
  return Math.min(getWidth(entry), besideName + firstLetters)
}

/**
 * The width of an entry that gets less than its own, and how its name fits in
 * it: with its start shortened and its end whole, or, when that does not fit,
 * cut off at the end so that the start stays. Of the only entry, and of an end
 * that another entry has too, this is already so without room for the first
 * letters before it.
 */
function shorten(entry: HTMLElement, item: LegendItem, maxWidth: number) {
  const width = Math.max(maxWidth, getMinWidth(entry))
  const { name, end, besideName, measureText } = measureName(entry)
  const needsStart = props.legend.items.length === 1 || sharesEnd(item)
  const firstLetters = needsStart ? name.textContent.slice(0, 2) : ''
  const least = `${firstLetters}…${end}`
  if (end && measureText(least) > width - besideName) {
    return { maxWidth: width, isCutAtEnd: true }
  }
  const rest = getWidth(entry) - getWidth(name)
  const shortened = shortenAtWord(
    name.textContent,
    width - rest - 1,
    measureText,
  )
  return { maxWidth: width, shortened }
}

function getContentWidth(element: HTMLElement) {
  const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(element)
  return (
    getWidth(element) -
    Number.parseFloat(paddingInlineStart) -
    Number.parseFloat(paddingInlineEnd)
  )
}

/** Between the title and the entries, in rem as in the template */
const TITLE_GAP = 0.5

/**
 * One row of whole entries next to the whole title, if there is room. While a
 * finger reads it stays as it was, and the name in the title gives way.
 */
function fitBesideTitle(
  widths: number[],
  options: Parameters<typeof fitEntries>[1],
) {
  const title = measure.value?.querySelector('[data-legend-title-size]')
  if (!props.titleBeside || !title) return undefined
  if (kept.value && !kept.value.isBeside) return undefined
  const { fontSize } = getComputedStyle(document.documentElement)
  const gap = TITLE_GAP * Number.parseFloat(fontSize)
  let available = options.available - getWidth(title) - gap
  const needsMore = options.alwaysMore || widths.length > 1
  const least = widths[0] + (needsMore ? options.gap + options.moreWidth : 0)
  if (least > available) {
    if (!kept.value) return undefined
    const time = title.querySelector('[data-legend-time-size]')
    const room = options.available - (time ? getWidth(time) : 0) - gap
    available = Math.max(available, Math.min(least, room))
  }
  return {
    available,
    fitting: fitEntries(widths, { ...options, available, maxRows: 1 }),
  }
}

/** How the legend was, so the plot does not move under the finger that reads */
const kept = ref<{ height: number; rows: number; isBeside: boolean }>()
/** What the entries have next to a title that gives way */
const besideWidth = ref<number>()
const keptStyle = computed(() => {
  if (!kept.value) return undefined
  const minWidth = besideWidth.value
  return {
    minHeight: `${kept.value.height}px`,
    minWidth: minWidth === undefined ? undefined : `${minWidth}px`,
  }
})

/** Keeps the legend as it is now */
function keep() {
  const list = root.value?.querySelector<HTMLElement>('[role="toolbar"]')
  kept.value = undefined
  if (!list || props.overlay) return
  const tops = [
    ...list.querySelectorAll<HTMLElement>(
      '[data-legend-entry], [data-legend-more]',
    ),
  ].map((element) => element.getBoundingClientRect().top)
  if (tops.length === 0) return
  kept.value = {
    height: list.getBoundingClientRect().height,
    rows: new Set(tops.map(Math.round)).size,
    isBeside: isTitleBeside.value,
  }
}

watch(
  () => props.reading,
  (reading) => {
    if (reading) keep()
    else kept.value = undefined
  },
  { flush: 'pre' },
)

// A narrower legend stays as it was, e.g. next to a scroll bar. A wider one can
// do with fewer rows, as on a phone that is turned, but not with more. It is
// then kept as that one, so a somewhat narrower one does not go back.
watch(
  () => props.width,
  async (width, before) => {
    if (!kept.value || width <= before) return
    kept.value = { ...kept.value, height: 0 }
    // Once the wider one is laid out
    await nextTick()
    // Not when it is laid out anew, see below
    if (kept.value) keep()
  },
  { flush: 'pre' },
)

// In a window that gets low, or is not low any more, it is laid out anew
watch(
  () => props.titleBeside,
  () => {
    kept.value = undefined
    // Its width follows in the same frame; after that it is kept again
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (props.reading) keep()
      }),
    )
  },
  { flush: 'pre' },
)

/** Fewer letters of a name than this do not tell what it is */
const FEW_LETTERS = 4

/** A part of a name, and what an ellipsis leaves of it */
interface ShownPart {
  text: string
  shown: string
}

function getShownPart(
  element: Element,
  measureText: (text: string) => number,
): ShownPart {
  const text = element.textContent
  if (element.scrollWidth <= element.clientWidth) return { text, shown: text }
  const width = getWidth(element)
  let length = text.length - 1
  while (length > 0 && measureText(`${text.slice(0, length)}…`) > width)
    length--
  return { text, shown: text.slice(0, length) }
}

/** Different names of which what is shown does not say which is which */
function lookTheSame(a: ShownPart[], b: ShownPart[]) {
  return (
    a.length === b.length &&
    a.some(({ text }, index) => text !== b[index].text) &&
    a.every(
      ({ text, shown }, index) =>
        b[index].text.startsWith(shown) && text.startsWith(b[index].shown),
    )
  )
}

/** A name gets only a few letters, or looks the same as another one */
function hasNoRoomForNames() {
  const entries = root.value?.querySelectorAll<HTMLElement>(
    '[role="toolbar"] [data-legend-entry]',
  )
  const names: ShownPart[][] = []
  return [...(entries ?? [])].some((entry) => {
    const { name, whole, measureText } = measureName(entry)
    const least = Math.min(
      measureText(whole),
      measureText(`${whole.slice(0, FEW_LETTERS)}…`),
    )
    // A part of a pixel less is no letter less
    if (getWidth(name.parentElement!) < least - 1) return true
    const end = name.nextElementSibling
    const parts = (end ? [name, end] : [name]).map((part) =>
      getShownPart(part, measureText),
    )
    if (names.some((other) => lookTheSame(other, parts))) return true
    names.push(parts)
    return false
  })
}

// Also when it is as it was here: the chart can have another legend before
function setCrowded(value: boolean) {
  isCrowded.value = value
  emit('crowded', hidesValues.value)
}

// As a string, so it is not done again for each value under the finger
watch(
  () =>
    JSON.stringify([
      props.overlay,
      props.collapsed,
      props.reading,
      props.hasTooltip,
      // The time takes room as well
      !!props.readingText,
      props.width,
      props.legend.items.map(({ id, shortName, unit }) => [
        id,
        shortName,
        unit,
      ]),
      [...props.valueRooms.values()],
      density.value,
    ]),
  async () => {
    setCrowded(false)
    if (!props.overlay || !props.reading) return
    // With the values, and no wider than the plot
    await nextTick()
    setCrowded(hasNoRoomForNames())
  },
  { immediate: true, flush: 'post' },
)

/** The last one of an entry is whole: it can be shown shortened or with a value */
const getEntries = () =>
  new Map(
    [...root.value!.querySelectorAll<HTMLElement>('[data-legend-entry]')].map(
      (element) => [element.dataset.legendEntry, element],
    ),
  )

function fit() {
  const list = root.value?.querySelector<HTMLElement>('[role="toolbar"]')
  const more = measure.value?.querySelector('[data-legend-more-size]')
  if (!list || !more) return
  const style = getComputedStyle(list)
  const gap = Number.parseFloat(style.columnGap) || 0
  const listPadding = Number.parseFloat(style.paddingInlineEnd)
  // Not that of the list, which is narrower next to the title
  const hasTitleBeside = props.titleBeside && props.legend.title !== undefined
  const available =
    (hasTitleBeside ? getContentWidth(root.value!) : getWidth(list)) -
    listPadding
  // Not laid out, e.g. next to a maximized chart
  if (available <= 0) return
  const elements = getEntries()
  const measured = props.legend.items.flatMap(
    ({ id }) => elements.get(id) ?? [],
  )
  if (measured.length < props.legend.items.length) return
  const widths = measured.map(getWidth)
  const { items } = props.legend
  // The thresholds, which are after the series, can be hidden without the list
  const pinnable =
    items.length - 1 - items.findLastIndex((item) => !item.levels)
  const options = {
    moreWidth: getWidth(more),
    gap,
    available,
    maxRows: Math.min(props.maxRows, kept.value?.rows ?? Infinity),
    alwaysMore: alwaysMore.value,
    pinned: pinnable,
    minWidths: measured.map(getMinWidth),
  }
  const beside = fitBesideTitle(widths, options)
  isTitleBeside.value = !!beside
  besideWidth.value = beside?.available
  const { count, pinned, maxWidth } =
    beside?.fitting ?? fitEntries(widths, options)
  fitting.value = { count, pinned }
  // Also the only entry, when it leaves no room for the button on its row
  const isAlone = count === 1 && pinned === 0 && count < widths.length
  const limit = isAlone ? maxWidth : (beside?.available ?? available)
  shortened.value = new Map(
    widths
      .slice(0, count)
      .flatMap((width, index) =>
        width > limit
          ? [
              [
                props.legend.items[index].id,
                shorten(measured[index], props.legend.items[index], maxWidth),
              ] as const,
            ]
          : [],
      ),
  )
  const nowTitle = measure.value?.querySelector('[data-legend-now-size]')
  // The button is narrower when it is only an icon, as no entry is left out
  const listButton = measure.value?.querySelector('[data-legend-list-size]')
  const listWidth = listButton ? getWidth(listButton) : options.moreWidth
  const isAll = count + pinned >= widths.length
  const moreWidths = {
    least: Math.min(listWidth, options.moreWidth),
    most: isAll ? listWidth : options.moreWidth,
  }
  now.fit(
    elements,
    items.flatMap((item, index) => {
      const isShown = index < count || index >= items.length - pinned
      const size = shortened.value.get(item.id)
      const width = size?.maxWidth ?? widths[index]
      const leastWidth = size && options.minWidths[index]
      return isShown ? [{ item, width, leastWidth }] : []
    }),
    {
      gap,
      available: beside?.available ?? available,
      moreWidths: alwaysMore.value || !isAll ? moreWidths : undefined,
      hasRoomInTitle:
        !props.titleBeside &&
        !!nowTitle &&
        getWidth(nowTitle) <= getContentWidth(root.value!),
    },
  )
}

onMounted(() => {
  fit()
  document.fonts?.addEventListener('loadingdone', fit)
})
onBeforeUnmount(() => document.fonts?.removeEventListener('loadingdone', fit))

// Not the values: their room is that of the longest one
watch(
  () => [
    props.legend.title,
    ...props.legend.items.flatMap((item) => [
      item.id,
      item.shortName,
      item.unit,
    ]),
    ...[...props.valueRooms.values()].flat(2),
    // The widest texts of the values now, which do not change with the time
    ...now.sizes.value.flatMap(({ key, entry }) => [key, ...entry.room.flat()]),
    props.reserveValues,
    props.reading,
    timeBeside.value,
    // Its digits all have the same width
    props.readingText?.replaceAll(/\d/g, '0'),
    props.maxRows,
    props.width,
    props.cornerWidth,
    props.overlay,
    props.titleBeside,
    density.value,
    alwaysMore.value,
  ],
  fit,
  { flush: 'post' },
)
</script>

<style scoped>
.measure {
  position: absolute;
  visibility: hidden;
  width: 0;
  height: 0;
  overflow: hidden;
}

/* The touch areas of the last row go on over the edge of the plot below it */
.chart-legend:not(.overlay) {
  z-index: 1;
}

/*
 * For touch the areas of two rows meet in the middle between them: each starts
 * there and has its 44px below the button, where the next row lies over it.
 */
.chart-legend :deep(:is([data-legend-entry], [data-legend-more])::before) {
  --beside: calc(-1 * min(2px, var(--ui-target-size)));
  inset: var(--beside);
  width: auto;
  height: auto;
  translate: none;
}

.overlay {
  max-width: 100%;
  /* Not below it, where the touch area of the last row goes on over the plot */
  overflow-x: clip;
  /* Inside the buttons, else it is cut off */
  --ui-ring-offset: calc(-1 * var(--ui-ring-width));
}
</style>
