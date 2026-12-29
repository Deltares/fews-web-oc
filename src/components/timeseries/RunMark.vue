<template>
  <span
    ref="mark"
    class="tw:inline-flex tw:shrink-0 tw:items-center tw:gap-1 tw:text-xs tw:tabular-nums"
    data-testid="run-mark"
  >
    <svg width="20" height="8" viewBox="0 0 20 8" aria-hidden="true">
      <line
        x2="20"
        y1="4"
        y2="4"
        :stroke-width="pattern.minWidth"
        :stroke-dasharray="pattern.dash"
        :style="{ stroke: ownColor ?? 'currentColor' }"
      />
    </svg>
    <span v-if="number !== undefined">[{{ number }}]</span>
  </span>
</template>

<script setup lang="ts">
/**
 * The line of a run in its color, with the number and the pattern that it has
 * in the open charts when a chart compares it.
 */
import { computed, useTemplateRef } from 'vue'
import { getRunPattern } from '@/lib/charts/v5/runPattern'
import { useRunColor } from '@/services/useRunColor'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useUserSettingsStore } from '@/stores/userSettings'

const props = defineProps<{ taskRunId: string; color?: string }>()

const mark = useTemplateRef<HTMLElement>('mark')
const ownColor = useRunColor(() => props.color, mark)
const shownRuns = useShownRunsStore()
const userSettings = useUserSettingsStore()
const number = computed(() => shownRuns.getNumber(props.taskRunId))
const pattern = computed(() =>
  // The other engine has solid lines
  getRunPattern(userSettings.chartEngine === 'v5' ? (number.value ?? 1) : 1),
)
</script>
