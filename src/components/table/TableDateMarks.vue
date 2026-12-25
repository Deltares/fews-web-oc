<template>
  <!--
    What a date cell has next to its date for the lines of T0 and Now. None
    of it is text, so copying the cell gives the date alone.

    The strip keeps room at the right of every date for the labels. A row
    that draws a line has the line over the whole width of the table and its
    label in the strip; the date column is sticky, so both stay in view when
    the table scrolls sideways.
  -->
  <span class="table-date-strip" aria-hidden="true"
    ><span
      v-for="label in strip"
      :key="label"
      class="table-date-strip__label"
      :data-label="label"
  /></span>
  <!-- For screen readers: "from T0 13:00" -->
  <span v-if="note" class="table-date-note" role="img" :aria-label="note" />
  <template v-for="group in groups" :key="group.edge">
    <span
      class="table-time-line"
      :class="[
        `table-time-line--${group.lines[0].id}`,
        `table-time-line--${group.edge}`,
        { 'table-time-line--inset': inset },
      ]"
      :data-testid="`table-time-line-${group.lines[0].id}`"
      aria-hidden="true"
    />
    <span
      class="table-time-line__labels"
      :class="`table-time-line__labels--${group.labelSide}`"
    >
      <UiTooltip
        v-for="line in group.lines"
        :key="line.id"
        :text="line.hint"
        side="top"
      >
        <template #activator="{ props: tooltipProps }">
          <span
            v-bind="tooltipProps"
            class="table-time-line__label"
            :class="`table-time-line__label--${line.id}`"
            :data-label="line.label"
            :data-testid="`table-time-line-label-${line.id}`"
            aria-hidden="true"
          />
        </template>
      </UiTooltip>
    </span>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'

export interface TableTimeLine {
  id: 't0' | 'now'
  /** The short label: "T0" or "Now" */
  label: string
  /** The label with its time in full, for the tooltip */
  hint: string
  /** The `data-row-id` of the row that draws the line */
  rowId: string
  edge: 'top' | 'bottom'
  /** Where the label is: over the line, or beside it at an end of the table */
  labelSide: 'center' | 'below' | 'above'
}

const props = withDefaults(
  defineProps<{
    /** The lines this row draws */
    lines?: readonly TableTimeLine[]
    /** What a line at this row says to a screen reader */
    note?: string
    /** The labels that need the most room, for the width of the strip */
    strip: readonly string[]
    /** The table has a column before the date, which the line leaves free */
    inset?: boolean
  }>(),
  { lines: undefined, note: undefined, inset: false },
)

// Lines at the same edge are one line with their labels next to each other
const groups = computed(() =>
  (['top', 'bottom'] as const).flatMap((edge) => {
    const lines = (props.lines ?? []).filter((line) => line.edge === edge)
    return lines.length ? [{ edge, lines, labelSide: lines[0].labelSide }] : []
  }),
)
</script>

<style scoped>
.table-date-strip {
  display: inline-block;
  height: 0;
  margin-left: 4px;
  overflow: hidden;
  vertical-align: middle;
  visibility: hidden;
}

.table-date-strip__label {
  display: inline-block;
  margin-left: 2px;
}

.table-date-strip__label,
.table-time-line__label {
  padding: 0 5px;
  font-size: 0.6875rem;
  font-weight: 500;
  line-height: 0.875rem;
  white-space: nowrap;
}

.table-date-strip__label::before,
.table-time-line__label::before {
  content: attr(data-label);
}

/* Has a size, so a screen reader does not skip it */
.table-date-note {
  display: inline-block;
  width: 1px;
  height: 1px;
  vertical-align: middle;
}

/* The date cell is sticky, which makes it the box these are placed in */
.table-time-line {
  --table-time-line-color: var(--ui-on-surface);
  position: absolute;
  top: 0;
  left: 0;
  width: var(--table-line-width, 100%);
  height: 0;
  border-top: 2px solid var(--table-time-line-color);
  pointer-events: none;
}

.table-time-line--inset {
  width: calc(
    var(--table-line-width, 100%) - var(--ui-table-selection-width, 0px)
  );
}

.table-time-line--bottom {
  top: auto;
  bottom: 0;
}

.table-time-line--now {
  --table-time-line-color: var(--ui-primary);
}

/* In the strip at the right of the date, centred on the line */
.table-time-line__labels {
  position: absolute;
  top: 1px;
  right: var(--ui-control-px);
  z-index: 1;
  /* Not a flex box: that breaks the line of a copied row after the date */
  line-height: 0;
  white-space: nowrap;
  transform: translateY(-50%);
}

.table-time-line__label {
  display: inline-block;
}

.table-time-line__label ~ .table-time-line__label {
  margin-left: 2px;
}

.table-time-line__labels--below {
  top: 3px;
  transform: none;
}

.table-time-line__labels--above {
  top: auto;
  bottom: 3px;
  transform: none;
}

.table-time-line__label {
  border-radius: var(--ui-radius-control);
  background: var(--ui-on-surface);
  color: var(--ui-surface);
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
