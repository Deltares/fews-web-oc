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
  />
  <div
    v-else
    class="tw:inline-flex tw:flex-col tw:gap-2 tw:select-none tw:w-64"
    :aria-label="ariaLabel"
  >
    <div :class="calendarHeaderClasses">
      <button
        type="button"
        :aria-label="previousLabel ?? 'Previous page'"
        :class="calendarNavButtonClasses"
        @click="pageStart -= pageSize"
      >
        <UiIcon name="mdi-chevron-left" size="sm" />
      </button>
      <span :class="calendarHeadingClasses">{{ pageLabel }}</span>
      <button
        type="button"
        :aria-label="nextLabel ?? 'Next page'"
        :class="calendarNavButtonClasses"
        @click="pageStart += pageSize"
      >
        <UiIcon name="mdi-chevron-right" size="sm" />
      </button>
    </div>
    <div
      ref="gridRef"
      role="grid"
      :aria-label="ariaLabel ?? pageLabel"
      class="tw:grid tw:grid-cols-3 tw:gap-y-1"
      @mouseleave="hoveredIndex = undefined"
      @keydown="onGridKeydown"
    >
      <div
        v-for="(row, rowIndex) in rows"
        :key="rowIndex"
        role="row"
        class="tw:contents"
      >
        <div
          v-for="cell in row"
          :key="cell.index"
          role="gridcell"
          class="tw:flex tw:justify-center"
        >
          <button
            type="button"
            :tabindex="cell.index === focusableIndex ? 0 : -1"
            :data-index="cell.index"
            :data-selected="isInRange(cell.index) ? '' : undefined"
            :data-range-start="isRangeStart(cell.index) ? '' : undefined"
            :data-range-middle="isRangeMiddle(cell.index) ? '' : undefined"
            :data-range-end="isRangeEnd(cell.index) ? '' : undefined"
            :data-today="cell.index === currentIndex ? '' : undefined"
            :aria-pressed="isInRange(cell.index)"
            :aria-current="cell.index === currentIndex ? 'date' : undefined"
            :class="periodCellClasses"
            @click="onCellSelect(cell.index)"
            @mouseenter="hoveredIndex = cell.index"
            @focus="onCellFocus(cell.index)"
          >
            {{ cell.label }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { CalendarValue, ISOMonth } from '@ui-sdk/core/calendar'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { focusRingClasses, touchTargetClasses } from '../button/variants'
import UiIcon from '../icon/UiIcon.vue'
import UiCalendar from './UiCalendar.vue'
import {
  calendarHeaderClasses,
  calendarHeadingClasses,
  calendarNavButtonClasses,
} from './classes'
import { toIsoDate } from './conversion'

export type UiPeriodUnit = 'day' | 'month' | 'year'

const props = withDefaults(
  defineProps<{
    unit: UiPeriodUnit
    anchor?: string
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

const resolvedTimeZone = computed(() => props.timeZone ?? getDisplayTimeZone())
const resolvedNow = computed(
  () => props.now ?? toIsoDate(new Date(), resolvedTimeZone.value),
)

function parseIsoParts(iso: string): [number, number, number] {
  const [y, m = 1, d = 1] = iso.split('-').map(Number)
  return [y, m, d]
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

// Day mode delegates directly to UiCalendar in range mode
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

// Month & Year grid (12 cells per page, roving tabindex)
const pageSize = 12
const columns = 3
const gridRef = ref<HTMLElement | null>(null)
const pendingStart = ref<number | undefined>(undefined)
const hoveredIndex = ref<number | undefined>(undefined)
const focusedIndex = ref<number | undefined>(undefined)

function toIndex(iso: string): number {
  const [year, month] = parseIsoParts(iso)
  return props.unit === 'month' ? year * 12 + (month - 1) : year
}

function toRangeStartIso(index: number): string {
  if (props.unit === 'month') {
    const year = Math.floor(index / 12)
    const month = (index % 12) + 1
    return `${year}-${pad2(month)}-01`
  }
  return `${index}-01-01`
}

function toRangeEndIso(index: number): string {
  if (props.unit === 'month') {
    const year = Math.floor(index / 12)
    const month = (index % 12) + 1
    return `${year}-${pad2(month)}-${pad2(daysInMonth(year, month))}`
  }
  return `${index}-12-31`
}

function pageStartFor(iso: string): number {
  const index = toIndex(iso)
  return Math.floor(index / pageSize) * pageSize
}

const pageStart = ref(
  pageStartFor(props.anchor ?? model.value?.[1] ?? resolvedNow.value),
)

watch([() => props.unit, () => props.anchor], ([, nextAnchor]) => {
  pendingStart.value = undefined
  pageStart.value = pageStartFor(
    nextAnchor ?? model.value?.[1] ?? resolvedNow.value,
  )
})

const currentIndex = computed(() => toIndex(resolvedNow.value))

const activeBounds = computed<[number, number] | null>(() => {
  if (pendingStart.value !== undefined) {
    const other = hoveredIndex.value ?? pendingStart.value
    return pendingStart.value <= other
      ? [pendingStart.value, other]
      : [other, pendingStart.value]
  }
  if (!model.value) return null
  return [toIndex(model.value[0]), toIndex(model.value[1])]
})

function isInRange(index: number): boolean {
  if (!activeBounds.value) return false
  return index >= activeBounds.value[0] && index <= activeBounds.value[1]
}

function isRangeStart(index: number): boolean {
  return activeBounds.value !== null && index === activeBounds.value[0]
}

function isRangeEnd(index: number): boolean {
  return activeBounds.value !== null && index === activeBounds.value[1]
}

function isRangeMiddle(index: number): boolean {
  return (
    activeBounds.value !== null &&
    index > activeBounds.value[0] &&
    index < activeBounds.value[1]
  )
}

const cells = computed(() => {
  const formatter =
    props.unit === 'month'
      ? new Intl.DateTimeFormat(props.locale, {
          month: 'short',
          timeZone: 'UTC',
        })
      : undefined
  return Array.from({ length: pageSize }, (_, offset) => {
    const index = pageStart.value + offset
    const label = formatter
      ? formatter.format(new Date(Date.UTC(2026, offset, 1)))
      : String(index)
    return { index, label }
  })
})

const rows = computed(() => {
  const result: Array<typeof cells.value> = []
  for (let i = 0; i < cells.value.length; i += columns) {
    result.push(cells.value.slice(i, i + columns))
  }
  return result
})

const pageLabel = computed(() => {
  if (props.unit === 'month') return String(Math.floor(pageStart.value / 12))
  return `${pageStart.value} – ${pageStart.value + pageSize - 1}`
})

const focusableIndex = computed(() => {
  const min = pageStart.value
  const max = pageStart.value + pageSize - 1
  if (
    focusedIndex.value !== undefined &&
    focusedIndex.value >= min &&
    focusedIndex.value <= max
  ) {
    return focusedIndex.value
  }
  if (
    activeBounds.value &&
    activeBounds.value[0] >= min &&
    activeBounds.value[0] <= max
  ) {
    return activeBounds.value[0]
  }
  if (currentIndex.value >= min && currentIndex.value <= max) {
    return currentIndex.value
  }
  return min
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
  const start = Math.min(pendingStart.value, index)
  const end = Math.max(pendingStart.value, index)
  pendingStart.value = undefined
  model.value = [toRangeStartIso(start), toRangeEndIso(end)]
}

async function moveFocus(next: number) {
  if (next < pageStart.value || next >= pageStart.value + pageSize) {
    pageStart.value = Math.floor(next / pageSize) * pageSize
  }
  focusedIndex.value = next
  await nextTick()
  gridRef.value
    ?.querySelector<HTMLButtonElement>(`button[data-index="${next}"]`)
    ?.focus()
}

function onGridKeydown(event: KeyboardEvent) {
  const current = focusableIndex.value
  const keyDelta: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
    PageUp: -pageSize,
    PageDown: pageSize,
  }
  if (event.key in keyDelta) {
    event.preventDefault()
    void moveFocus(current + keyDelta[event.key])
  } else if (event.key === 'Home') {
    event.preventDefault()
    void moveFocus(pageStart.value)
  } else if (event.key === 'End') {
    event.preventDefault()
    void moveFocus(pageStart.value + pageSize - 1)
  } else if (event.key === 'Escape' && pendingStart.value !== undefined) {
    event.preventDefault()
    pendingStart.value = undefined
  }
}

const periodCellClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:w-full',
  'tw:h-(--ui-control-height-sm) tw:px-2 tw:rounded-(--ui-radius-control)',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-transparent',
  'tw:bg-transparent tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)',
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-selected:bg-(--ui-hover)',
  'tw:data-today:border-(--ui-brand) tw:data-today:font-semibold',
  'tw:data-range-middle:bg-(--ui-active) tw:data-range-middle:rounded-none',
  'tw:data-range-start:bg-(--ui-brand) tw:data-range-start:text-(--ui-on-primary) tw:data-range-start:rounded-s-(--ui-radius-control) tw:data-range-start:rounded-e-none',
  'tw:data-range-end:bg-(--ui-brand) tw:data-range-end:text-(--ui-on-primary) tw:data-range-end:rounded-e-(--ui-radius-control) tw:data-range-end:rounded-s-none',
  'tw:[&[data-range-start][data-range-end]]:rounded-(--ui-radius-control)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
</script>
