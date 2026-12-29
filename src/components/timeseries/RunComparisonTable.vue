<template>
  <!-- The note around it scrolls, so the headings and the runs stay in view -->
  <table
    class="tw:border-separate tw:border-spacing-0 tw:whitespace-nowrap tw:tabular-nums"
    data-testid="run-comparison-table"
  >
    <caption class="tw:text-start tw:whitespace-normal tw:text-muted">
      <!-- As wide as what is in view, not as the table -->
      <span
        class="tw:sticky tw:start-0 tw:inline-block tw:w-max tw:max-w-[100cqw] tw:px-2"
        >{{ caption }}</span
      >
    </caption>
    <thead>
      <tr>
        <th
          v-for="(heading, index) in headings"
          :key="heading"
          scope="col"
          :class="index === 0 ? 'tw:start-0 tw:z-2 tw:ps-2' : 'tw:z-1 tw:ps-0'"
          class="tw:sticky tw:top-0 tw:border-0 tw:border-b tw:border-solid tw:border-border tw:bg-surface tw:py-0 tw:pe-4 tw:text-start tw:font-medium"
        >
          {{ heading }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.name">
        <th
          scope="row"
          class="tw:sticky tw:start-0 tw:bg-surface tw:py-0 tw:ps-2 tw:pe-4 tw:text-start tw:align-top tw:font-normal"
        >
          <!-- Leaves room for the other columns, that scroll below it -->
          <div class="tw:w-max tw:max-w-[40cqw] tw:whitespace-normal">
            {{ row.name }}
          </div>
        </th>
        <td
          v-for="(text, index) in row.cells"
          :key="index"
          :colspan="index === row.cells.length - 1 ? row.lastSpan : undefined"
          class="tw:py-0 tw:ps-0 tw:pe-4 tw:align-top"
        >
          {{ text }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
/** Three or more runs of a series, each in a row; in a container that scrolls */
export interface RunComparisonRow {
  /** The run, with its T0 */
  name: string
  cells: string[]
  /** How many columns the last cell has */
  lastSpan?: number
}

defineProps<{
  caption: string
  headings: string[]
  rows: RunComparisonRow[]
}>()
</script>
