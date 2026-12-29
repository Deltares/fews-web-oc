<template>
  <!-- Only the table scrolls sideways, so the text beside it stays in view -->
  <div
    ref="area"
    :tabindex="isScrollable ? 0 : undefined"
    :role="isScrollable ? 'region' : undefined"
    :aria-label="isScrollable ? caption : undefined"
    class="tw:@container tw:max-w-full tw:overflow-x-auto"
    data-testid="run-comparison-scroll"
  >
    <table
      class="tw:border-collapse tw:whitespace-nowrap tw:tabular-nums"
      data-testid="run-comparison-table"
    >
      <caption class="tw:text-start tw:whitespace-normal tw:text-muted">
        <!-- As wide as what is in view, not as the table -->
        <span class="tw:sticky tw:start-0 tw:inline-block tw:max-w-[100cqw]">{{
          caption
        }}</span>
      </caption>
      <thead>
        <tr class="tw:border-0 tw:border-b tw:border-solid tw:border-border">
          <th
            v-for="(heading, index) in headings"
            :key="heading"
            scope="col"
            :class="{ 'tw:sticky tw:start-0 tw:bg-surface': index === 0 }"
            class="tw:py-0 tw:ps-0 tw:pe-4 tw:text-start tw:font-medium"
          >
            {{ heading }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.name">
          <th
            scope="row"
            class="tw:sticky tw:start-0 tw:bg-surface tw:py-0 tw:ps-0 tw:pe-4 tw:text-start tw:align-top tw:font-normal"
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
  </div>
</template>

<script setup lang="ts">
/** Three or more runs of a series, each in a row */
import { ref, useTemplateRef } from 'vue'
import { useResizeObserver } from '@vueuse/core'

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

// With the keyboard only an element that has the focus can be scrolled
const area = useTemplateRef<HTMLElement>('area')
const isScrollable = ref(false)
useResizeObserver(
  () => [area.value, area.value?.firstElementChild as HTMLElement | null],
  () => {
    const { scrollWidth = 0, clientWidth = 0 } = area.value ?? {}
    isScrollable.value = scrollWidth > clientWidth
  },
)
</script>
