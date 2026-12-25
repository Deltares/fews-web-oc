<template>
  <UiChip
    v-if="status"
    square
    :color="status.isSame ? 'primary' : 'warning'"
    class="report-time-chip tw:my-auto tw:max-w-full tw:min-w-0"
    data-testid="screenshot-time-status"
  >
    <span class="tw:truncate">{{ status.text }}</span>
  </UiChip>
</template>

<script setup lang="ts">
/** Says whether a map has the time of the report it is for */
import UiChip from '@/components/ui/chip/UiChip.vue'
import type { ReportTimeStatus } from '@/lib/dynamic-report/screenshotDialog'

defineProps<{ status?: ReportTimeStatus }>()
</script>

<style scoped>
/* Next to a time, the time keeps its room */
.report-time-chip {
  flex: 0 1000 auto;
}
</style>
