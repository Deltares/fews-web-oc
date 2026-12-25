<template>
  <!--
    Only the value is text. The marks, the box of a gap and the zeros a value
    gets for the decimals of its column are drawn, with a name for screen
    readers: copying cells gives the values as they are. A cell outside the
    range of its series has nothing, and no name either.
  -->
  <span
    v-if="cell"
    class="table-cell-with-flag"
    :class="cell.groupClass"
    :style="cell.valuesStyle"
  >
    <!-- Most cells have no mark: one block, so those cells are fewer nodes -->
    <template v-if="cell.hasMarks">
      <!--
        The line of a run of values with the same flag, at the left edge of
        the cell. It has the name of the flag for a value; the shape next to
        it is only on the first cell of the run and the first one in view.
      -->
      <span
        v-if="cell.run"
        class="table-cell__run"
        :data-run="cell.run"
        :data-quiet="cell.isQuiet || undefined"
        :role="cell.hasValue ? 'img' : undefined"
        :aria-label="cell.hasValue ? cell.markText : undefined"
      />
      <svg
        v-if="hasShape"
        class="table-cell__mark"
        :data-shape="cell.shape"
        :data-flag="cell.run ?? 'accumulation-reset'"
        viewBox="0 0 12 12"
        :role="cell.run ? undefined : 'img'"
        :aria-hidden="cell.run ? 'true' : undefined"
        :aria-label="cell.run ? undefined : cell.markText"
      >
        <polygon v-if="cell.shape === 'triangle'" points="6,1 11.5,11 0.5,11" />
        <polygon
          v-else-if="cell.shape === 'diamond'"
          points="6,0.5 11.5,6 6,11.5 0.5,6"
        />
        <circle v-else cx="6" cy="6" r="5" />
      </svg>
      <!-- A corner of the cell: it takes no room from the value -->
      <svg
        v-if="cell.hasComment"
        class="table-cell__comment"
        viewBox="0 0 9 9"
        role="img"
        :aria-label="cell.texts.comment"
      >
        <polygon points="0,0 9,0 9,9" />
      </svg>
      <svg
        v-if="cell.isEdited"
        class="table-cell__pencil"
        viewBox="0 0 12 12"
        role="img"
        :aria-label="cell.texts.edited"
      >
        <path d="M1 11l.6-2.8L8.6 1.2l2.2 2.2-7 7z" />
      </svg>
    </template>
    <!-- The zeros for the decimals of the column are drawn after the value -->
    <span
      v-if="cell.hasValue"
      class="value"
      :data-padding="cell.padding || undefined"
      >{{ cell.datum.y }}</span
    >
    <svg
      v-else-if="cell.isGap"
      class="table-cell__gap"
      viewBox="0 0 30 12"
      role="img"
      :aria-label="cell.texts.noValue"
    >
      <rect x="0.75" y="0.75" width="28.5" height="10.5" rx="2" />
    </svg>
  </span>
</template>

<script setup lang="ts">
// The flag colours; App.vue has them too, the component gallery has not
import '@/assets/fews-flags.css'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'
import { hasCellValue, isEditedCell } from '@/lib/table/cellMark'
import { getColumnPadding } from '@/lib/table/columnFormat'
import { CellKind, getRunKind, hasRunShape } from '@/lib/table/seriesCells'
import { computed, inject } from 'vue'
import { tableCellColumnsKey, tableCellPlacesKey } from './tableCellColumns'
import { defaultTableCellTexts, tableCellTextsKey } from './tableCellTexts'

interface Props {
  id: string
  item: TableData
}

const props = defineProps<Props>()
// The decimals of the column and whether it starts a group, from the table
const columns = inject(tableCellColumnsKey, undefined)
const injectedTexts = inject(tableCellTextsKey, undefined)
// Where the cell is in its series: in a run, in a gap or outside the range
const places = inject(tableCellPlacesKey, undefined)

const noDatum: Partial<TableSeriesData> = {}

// One computed for all of the cell: cells are made and removed all the time
// while the table scrolls
const cell = computed(() => {
  const item = props.item[props.id]
  if (item instanceof Date) return undefined
  const datum: Partial<TableSeriesData> = item?.y === undefined ? noDatum : item
  const hasValue = hasCellValue(datum)

  const { series, row, run } = getPlace()
  // A cell on its own, without a table: what its event tells
  const ownRun = series || !hasValue ? undefined : getRunKind(datum)
  const isGap =
    series && row !== undefined
      ? series.kinds[row] === CellKind.Gap
      : datum !== noDatum && !hasValue
  const hasComment = Boolean(datum.comment)
  const isEdited = isEditedCell(datum)
  const runKind = run?.kind ?? ownRun
  const isReset = hasValue && datum.flagEdit === 'Accumulation Reset'
  if (datum === noDatum && !isGap && !runKind) return undefined

  const column = columns?.value.get(props.id)
  const texts = injectedTexts?.value ?? defaultTableCellTexts
  return {
    datum,
    texts,
    groupClass: column?.startsGroup ? 'table-cell--starts-group' : undefined,
    // Only a cell with a mark of a flag needs to know where the numbers are
    valuesStyle:
      column?.width && (runKind || isReset)
        ? { '--table-cell-values': column.width }
        : undefined,
    hasValue,
    isGap,
    row,
    run: runKind,
    stretch: run,
    // Every value of the series has this flag: the header says so once
    isQuiet: series?.allFlagged !== undefined,
    shape: getShape(runKind, isReset),
    markText: datum.flagEdit ? texts.quality[datum.flagEdit] : undefined,
    hasComment,
    isEdited,
    hasMarks: Boolean(runKind) || isReset || hasComment || isEdited,
    // Zeros are added after the value, the value itself is never rounded
    padding:
      hasValue && column
        ? getColumnPadding(datum.y as number, column.decimals)
        : '',
  }
})

/** The cell in its series: the row of the model and the run it is in */
function getPlace() {
  const cells = places?.cells.value
  const series = cells?.series.get(props.id)
  if (!cells || !series) return {}
  const row = cells.rowOfTime.get(props.item.date.getTime())
  if (row === undefined) return { series }
  return { series, row, run: series.runs[series.runOfRow[row]] }
}

function getShape(run: string | undefined, isReset: boolean) {
  if (run === 'doubtful') return 'triangle'
  if (run) return 'diamond'
  return isReset ? 'circle' : undefined
}

// On its own: the row at the top of the view changes with every row that
// scrolls by, and only the cells that get or lose the shape are drawn again
const hasShape = computed(() => {
  const current = cell.value
  if (!current?.shape) return false
  if (!current.run) return true
  if (current.isQuiet) return false
  if (!current.stretch || current.row === undefined || !places) return true
  return hasRunShape(
    current.stretch,
    current.row,
    places.descending.value,
    places.firstRowInView.value,
  )
})
</script>

<style scoped>
.table-cell-with-flag {
  width: 100%;
  /* Also without a value: a place to point at for the tooltip of its flag */
  min-height: 1lh;
  display: inline-block;
  white-space: nowrap;
  vertical-align: middle;
}

/*
 * The marks of a flag are at the left, so the value keeps the right edge
 * for itself: the line of a run and, next to it, the shape. Their place is
 * that of the cell, which the table makes the box they are positioned in.
 *
 * In a table they stand directly before the numbers of the column, at the
 * left of the room its longest value needs: one straight place for all rows,
 * also in a column that its header makes wider than its numbers.
 */
.table-cell__run {
  position: absolute;
  top: 0;
  bottom: calc(-1 * var(--ui-border-width));
  left: 5px;
  width: 0;
  border-left: 3px solid var(--table-flag-line);
  pointer-events: none;
}

[style*='--table-cell-values'] > .table-cell__run {
  right: calc(var(--ui-control-px) + var(--table-cell-values) - 3px);
  left: auto;
}

[style*='--table-cell-values'] > .table-cell__mark {
  right: calc(var(--ui-control-px) + var(--table-cell-values) - 15px);
  left: auto;
}

/* Doubtful is dashed, unreliable solid: told apart without colour */
.table-cell__run[data-run='doubtful'] {
  border-left-style: dashed;
}

/* Every value of the series has the flag: a quiet line, the header says it */
.table-cell__run[data-quiet] {
  border-left-width: 2px;
  opacity: 0.5;
}

.table-cell__run,
.table-cell__mark {
  --table-flag: var(--flag-unreliable-color);
  /* A yellow flag on white: mixed with the text colour it can be seen */
  --table-flag-line: color-mix(
    in srgb,
    var(--table-flag) 55%,
    var(--ui-on-surface)
  );
}

[data-run='doubtful'],
[data-flag='doubtful'] {
  --table-flag: var(--flag-doubtful-color);
}

[data-run='persistent-unreliable'],
[data-flag='persistent-unreliable'] {
  --table-flag: var(--flag-persistent-unreliable-color);
}

[data-flag='accumulation-reset'] {
  --table-flag: var(--flag-accumulation-reset-color);
}

/* The shape tells the quality, the colour is the one of the flag */
.table-cell__mark {
  position: absolute;
  top: 50%;
  left: 11px;
  width: 11px;
  height: 11px;
  overflow: visible;
  transform: translateY(-50%);
  fill: var(--table-flag);
  stroke: currentColor;
  stroke-width: 1px;
  stroke-linejoin: round;
  pointer-events: none;
}

.table-cell__comment {
  position: absolute;
  top: 0;
  right: 0;
  width: 9px;
  height: 9px;
  fill: var(--ui-primary);
  pointer-events: none;
}

/* Before the value, which stays at the right edge */
.table-cell__pencil {
  display: inline-block;
  width: 11px;
  height: 11px;
  margin-right: 5px;
  overflow: visible;
  color: var(--ui-muted);
  vertical-align: -1px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1px;
  stroke-linejoin: round;
}

/* A drawing of an empty place: it has a name and is not text */
.table-cell__gap {
  display: inline-block;
  width: 30px;
  max-width: 100%;
  height: 12px;
  vertical-align: -1px;
  fill: none;
  stroke: color-mix(in srgb, var(--ui-muted) 75%, var(--ui-on-surface));
  stroke-width: 1.5px;
  stroke-dasharray: 3 2;
}

.value[data-padding]::after {
  content: attr(data-padding);
}

.value {
  display: inline-block;
  line-height: 100%;
  min-width: 10px;
}
</style>
