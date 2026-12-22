<template>
  <UiCalendar
    v-if="unit === 'day'"
    v-model="dayModel"
    v-model:month="dayMonth"
    mode="range"
    :today="resolvedNow"
    :locale="locale"
    :time-zone="resolvedTimeZone"
    :previous-label="previousLabel"
    :next-label="nextLabel"
    :aria-label="ariaLabel"
    data-name="ui-period-picker"
  />
  <div v-else data-name="ui-period-picker" :class="periodPickerClasses">
    <div :class="calendarHeaderClasses">
      <button
        type="button"
        :aria-label="previousLabel ?? t('common.previousPage')"
        :class="calendarNavButtonClasses"
        @click="pageStart -= periodPageSize"
      >
        <UiIcon name="mdi-chevron-left" size="sm" />
      </button>
      <span :class="calendarHeadingClasses">{{ pageLabel }}</span>
      <button
        type="button"
        :aria-label="nextLabel ?? t('common.nextPage')"
        :class="calendarNavButtonClasses"
        @click="pageStart += periodPageSize"
      >
        <UiIcon name="mdi-chevron-right" size="sm" />
      </button>
    </div>
    <table
      ref="gridRef"
      role="grid"
      :aria-label="ariaLabel ?? pageLabel"
      :class="periodGridClasses"
      @mouseleave="hoveredIndex = undefined"
      @keydown="onGridKeydown"
    >
      <thead class="tw:sr-only">
        <tr>
          <th :colspan="periodColumns">{{ pageLabel }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, rowIndex) in rows"
          :key="rowIndex"
          :class="periodRowClasses"
        >
          <td v-for="cell in row" :key="cell.index" class="tw:p-0">
            <button
              type="button"
              :tabindex="cell.index === focusableIndex ? 0 : -1"
              :data-index="cell.index"
              :data-selected="inRange(cell.index) ? '' : undefined"
              :data-range-start="cell.index === bounds?.[0] ? '' : undefined"
              :data-range-middle="inRangeMiddle(cell.index) ? '' : undefined"
              :data-range-end="cell.index === bounds?.[1] ? '' : undefined"
              :data-today="cell.index === currentIndex ? '' : undefined"
              :aria-pressed="inRange(cell.index)"
              :aria-current="cell.index === currentIndex ? 'date' : undefined"
              :class="periodCellClasses"
              @click="onCellSelect(cell.index)"
              @mouseenter="hoveredIndex = cell.index"
              @focus="onCellFocus(cell.index)"
            >
              {{ cell.label }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
/**
 * Picks a range of whole days, months or years, as a pair of ISO dates from
 * the first day of the first period to the last day of the last. Days use
 * UiCalendar in range mode; months and years a grid of 12 per page.
 *
 * In the grid, a first press starts the range and a second ends it, in
 * either order; Escape drops a started range. One tab stop: the arrow keys,
 * Page Up, Page Down, Home and End move between the periods, paging as
 * needed.
 */
import { computed, nextTick, ref, watch } from 'vue'
import type { CalendarValue, ISOMonth } from '@ui-sdk/core/calendar'
import { useUiI18n } from '../config'
import UiIcon from '../icon/UiIcon.vue'
import UiCalendar from './UiCalendar.vue'
import {
  calendarHeaderClasses,
  calendarHeadingClasses,
  calendarNavButtonClasses,
  periodCellClasses,
  periodGridClasses,
  periodRowClasses,
  periodPickerClasses,
} from './classes'
import {
  periodBounds,
  periodColumns,
  periodEnd,
  periodIndex,
  periodKeyTarget,
  periodPage,
  periodPageSize,
  periodStart,
} from './period'
import { useAppLocale, useToday } from './useDateTimeField'

export type UiPeriodUnit = 'day' | 'month' | 'year'

const props = withDefaults(
  defineProps<{
    unit: UiPeriodUnit
    /** A date in the month or page to show first; the selection or today by default */
    anchor?: string
    /** Today, as an ISO date; in `timeZone` by default */
    now?: string
    locale?: string
    timeZone?: string
    previousLabel?: string
    nextLabel?: string
    ariaLabel?: string
  }>(),
  {
    anchor: undefined,
    now: undefined,
    locale: undefined,
    timeZone: undefined,
    previousLabel: undefined,
    nextLabel: undefined,
    ariaLabel: undefined,
  },
)

const model = defineModel<[string, string] | null>({ default: null })

const { t } = useUiI18n()
const resolvedLocale = useAppLocale(() => props.locale)
const { resolvedTimeZone, resolvedToday: resolvedNow } = useToday(
  () => props.timeZone,
  () => props.now,
)

// Days: UiCalendar in range mode
const dayModel = computed<CalendarValue>({
  get: () => model.value,
  set: (value) => {
    if (Array.isArray(value) && value.length === 2) {
      model.value = [value[0], value[1]]
    } else if (value === null) {
      model.value = null
    }
  },
})

const dayMonth = ref<ISOMonth | undefined>(
  (props.anchor ?? model.value?.[1] ?? resolvedNow.value).slice(
    0,
    7,
  ) as ISOMonth,
)

watch(
  () => props.anchor,
  (nextAnchor) => {
    if (!nextAnchor) return
    dayMonth.value = nextAnchor.slice(0, 7) as ISOMonth
  },
)

// Months and years: a grid with roving focus
const gridUnit = computed(() => (props.unit === 'year' ? 'year' : 'month'))
const gridRef = ref<HTMLElement | null>(null)
const pendingStart = ref<number | undefined>(undefined)
const hoveredIndex = ref<number | undefined>(undefined)
const focusedIndex = ref<number | undefined>(undefined)

function anchorIndex(anchor = props.anchor) {
  return periodIndex(
    anchor ?? model.value?.[1] ?? resolvedNow.value,
    gridUnit.value,
  )
}

const pageStart = ref(periodPage(anchorIndex()))

watch([() => props.unit, () => props.anchor], ([, nextAnchor]) => {
  pendingStart.value = undefined
  pageStart.value = periodPage(anchorIndex(nextAnchor))
})

const currentIndex = computed(() =>
  periodIndex(resolvedNow.value, gridUnit.value),
)

const bounds = computed<[number, number] | null>(() => {
  if (pendingStart.value !== undefined) {
    return periodBounds(
      pendingStart.value,
      hoveredIndex.value ?? pendingStart.value,
    )
  }
  if (!model.value) return null
  return [
    periodIndex(model.value[0], gridUnit.value),
    periodIndex(model.value[1], gridUnit.value),
  ]
})

function inRange(index: number): boolean {
  return !!bounds.value && index >= bounds.value[0] && index <= bounds.value[1]
}

function inRangeMiddle(index: number): boolean {
  return !!bounds.value && index > bounds.value[0] && index < bounds.value[1]
}

const cells = computed(() => {
  const formatter =
    gridUnit.value === 'month'
      ? new Intl.DateTimeFormat(resolvedLocale.value, {
          month: 'short',
          timeZone: 'UTC',
        })
      : undefined
  return Array.from({ length: periodPageSize }, (_, offset) => {
    const index = pageStart.value + offset
    const label = formatter
      ? formatter.format(new Date(Date.UTC(2026, offset, 1)))
      : String(index)
    return { index, label }
  })
})

const rows = computed(() =>
  Array.from({ length: periodPageSize / periodColumns }, (_, row) =>
    cells.value.slice(row * periodColumns, (row + 1) * periodColumns),
  ),
)

const pageLabel = computed(() => {
  if (gridUnit.value === 'month') return String(pageStart.value / 12)
  return `${pageStart.value} – ${pageStart.value + periodPageSize - 1}`
})

// The tab stop: the period last focused, else the range start, else today,
// else the first on the page
const focusableIndex = computed(() => {
  const onPage = (index: number | undefined): index is number =>
    index !== undefined &&
    index >= pageStart.value &&
    index < pageStart.value + periodPageSize
  if (onPage(focusedIndex.value)) return focusedIndex.value
  if (onPage(bounds.value?.[0])) return bounds.value[0]
  if (onPage(currentIndex.value)) return currentIndex.value
  return pageStart.value
})

function onCellFocus(index: number) {
  focusedIndex.value = index
  if (pendingStart.value !== undefined) {
    hoveredIndex.value = index
  }
}

function onCellSelect(index: number) {
  if (pendingStart.value === undefined) {
    pendingStart.value = index
    hoveredIndex.value = index
    return
  }
  const [start, end] = periodBounds(pendingStart.value, index)
  pendingStart.value = undefined
  model.value = [
    periodStart(start, gridUnit.value),
    periodEnd(end, gridUnit.value),
  ]
}

async function moveFocus(next: number) {
  pageStart.value = periodPage(next)
  focusedIndex.value = next
  await nextTick()
  gridRef.value
    ?.querySelector<HTMLButtonElement>(`button[data-index="${next}"]`)
    ?.focus()
}

function onGridKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && pendingStart.value !== undefined) {
    event.preventDefault()
    pendingStart.value = undefined
    return
  }
  const next = periodKeyTarget(event.key, focusableIndex.value, pageStart.value)
  if (next === null) return
  event.preventDefault()
  void moveFocus(next)
}
</script>
