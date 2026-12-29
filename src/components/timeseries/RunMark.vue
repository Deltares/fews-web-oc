<template>
  <span
    class="tw:inline-flex tw:shrink-0 tw:items-center tw:gap-1 tw:text-xs tw:tabular-nums"
    data-testid="run-mark"
  >
    <svg width="20" height="8" viewBox="0 0 20 8" aria-hidden="true">
      <line
        x2="20"
        y1="4"
        y2="4"
        stroke-width="2.5"
        :style="{ stroke: color ?? 'currentColor' }"
      />
    </svg>
    <span v-if="number !== undefined">[{{ number }}]</span>
  </span>
</template>

<script setup lang="ts">
/**
 * The line of a run in its color, and its number in the open charts when a
 * chart compares it.
 */
import { computed } from 'vue'
import { useShownRunsStore } from '@/stores/shownRuns'

const props = defineProps<{ taskRunId: string; color?: string }>()

const shownRuns = useShownRunsStore()
const number = computed(() => shownRuns.getNumber(props.taskRunId))
</script>
