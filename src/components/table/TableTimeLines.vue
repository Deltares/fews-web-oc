<template>
  <!--
    Lines between the rows of the table, for T0 and Now. They are drawn in the
    scrolling part of the table, so they move with the rows without a script.
    Not for screen readers: the table says the same in the date cell of the row.
  -->
  <Teleport v-if="scrollElement" :to="scrollElement">
    <div
      v-for="boundary in boundaries"
      :key="boundary.key"
      class="table-time-line"
      :class="`table-time-line--${boundary.lines[0].id}`"
      :style="{ top: `${boundary.top}px`, width: `${width}px` }"
      :data-testid="`table-time-line-${boundary.lines[0].id}`"
      aria-hidden="true"
    >
      <span
        v-if="showLabels"
        class="table-time-line__labels"
        :class="`table-time-line__labels--${boundary.labelSide}`"
        :style="{ left: `${labelLeft}px` }"
      >
        <span
          v-for="line in boundary.lines"
          :key="line.id"
          class="table-time-line__label"
          :class="`table-time-line__label--${line.id}`"
          :data-testid="`table-time-line-label-${line.id}`"
          >{{ line.label }}</span
        >
      </span>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'

export interface TableTimeLine {
  id: 't0' | 'now'
  label: string
  /** The `data-row-id` of the row the line is at */
  rowId: string
  edge: 'top' | 'bottom'
  /** Where the label is: over the line, or next to it at the ends of the table */
  labelSide: 'center' | 'below' | 'above'
}

interface Boundary {
  key: string
  top: number
  labelSide: TableTimeLine['labelSide']
  lines: TableTimeLine[]
}

const props = withDefaults(
  defineProps<{
    /** The scrolling element of the table, which holds the `<table>` */
    scrollElement: HTMLElement | null
    lines: TableTimeLine[]
    /** The id of the sticky column the labels start after */
    labelColumnId?: string
    showLabels?: boolean
  }>(),
  { labelColumnId: 'date', showLabels: true },
)

const boundaries = shallowRef<Boundary[]>([])
const width = ref(0)
const labelLeft = ref(0)

let frame: number | undefined
let resizeObserver: ResizeObserver | undefined
let mutationObserver: MutationObserver | undefined
let observed: HTMLElement | null = null

function isSame(a: Boundary[], b: Boundary[]) {
  return (
    a.length === b.length &&
    a.every(
      (boundary, index) =>
        boundary.key === b[index].key &&
        boundary.top === b[index].top &&
        boundary.labelSide === b[index].labelSide &&
        boundary.lines.length === b[index].lines.length &&
        boundary.lines.every(
          (line, lineIndex) => line.label === b[index].lines[lineIndex].label,
        ),
    )
  )
}

/**
 * Reads where the rows of the lines are. A row that is not drawn, because
 * the table only draws the rows in view, has no line.
 */
function place() {
  frame = undefined
  const viewport = props.scrollElement
  const table = viewport?.querySelector('table')
  if (!viewport || !table) {
    boundaries.value = []
    return
  }

  const bounds = viewport.getBoundingClientRect()
  const left = bounds.left + viewport.clientLeft
  const top = bounds.top + viewport.clientTop
  const next = new Map<string, Boundary>()
  for (const line of props.lines) {
    const row = viewport.querySelector(
      `tbody tr[data-row-id="${CSS.escape(line.rowId)}"]`,
    )
    if (!row) continue
    const rowBounds = row.getBoundingClientRect()
    const y = line.edge === 'top' ? rowBounds.top : rowBounds.bottom
    const key = `${line.rowId}|${line.edge}`
    const boundary = next.get(key)
    if (boundary) {
      boundary.lines.push(line)
    } else {
      next.set(key, {
        key,
        top: Math.round(y - top + viewport.scrollTop),
        labelSide: line.labelSide,
        lines: [line],
      })
    }
  }

  const placed = [...next.values()]
  if (!isSame(boundaries.value, placed)) boundaries.value = placed
  width.value = table.offsetWidth
  const column = viewport.querySelector(
    `thead th[data-column-id="${CSS.escape(props.labelColumnId)}"]`,
  )
  labelLeft.value = column
    ? Math.round(column.getBoundingClientRect().right - left)
    : 0
}

function schedule() {
  frame ??= requestAnimationFrame(place)
}

function disconnect() {
  observed?.removeEventListener('scroll', schedule)
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
  observed = null
}

function connect(element: HTMLElement | null) {
  disconnect()
  if (!element) return
  observed = element
  element.addEventListener('scroll', schedule, { passive: true })
  resizeObserver = new ResizeObserver(schedule)
  resizeObserver.observe(element)
  const table = element.querySelector('table')
  if (table) resizeObserver.observe(table)
  // Rows come and go while the table scrolls or its data changes
  const body = element.querySelector('tbody')
  if (body) {
    mutationObserver = new MutationObserver(schedule)
    mutationObserver.observe(body, { childList: true })
  }
}

watch(() => props.scrollElement, connect, { immediate: true, flush: 'post' })
watch(() => props.lines, schedule, { flush: 'post' })

onBeforeUnmount(() => {
  disconnect()
  if (frame !== undefined) cancelAnimationFrame(frame)
})

defineExpose({ update: schedule })
</script>

<style scoped>
.table-time-line {
  --table-time-line-color: var(--ui-on-surface);
  position: absolute;
  left: 0;
  /* Above the cells and the sticky date column, below the header */
  z-index: 15;
  height: 0;
  border-top: 2px solid var(--table-time-line-color);
  transform: translateY(-1px);
  pointer-events: none;
}

.table-time-line--now {
  --table-time-line-color: var(--ui-primary);
}

.table-time-line__labels {
  position: sticky;
  display: inline-flex;
  gap: 2px;
  width: max-content;
  transform: translateY(-50%);
  /* The line is 2px and the labels are centred on it */
  margin-top: -1px;
  vertical-align: top;
}

.table-time-line__labels--below {
  transform: none;
  margin-top: 0;
}

.table-time-line__labels--above {
  transform: translateY(-100%);
  margin-top: -2px;
}

/* Low enough to stay between the text of the rows above and below */
.table-time-line__label {
  padding: 0 5px;
  border-radius: var(--ui-radius-control);
  background: var(--ui-on-surface);
  color: var(--ui-surface);
  font-size: 0.6875rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 0.875rem;
  white-space: nowrap;
}

.table-time-line__label--now {
  background: var(--ui-primary);
  color: var(--ui-on-primary);
}

@media (forced-colors: active) {
  .table-time-line {
    border-top-color: CanvasText;
  }

  .table-time-line__label {
    border: 1px solid CanvasText;
  }
}
</style>
