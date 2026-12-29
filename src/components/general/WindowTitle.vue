<template>
  <component :is="tag" class="window-title tw:min-w-0"><slot /></component>
</template>

<script setup lang="ts">
/**
 * The title of a window with charts, as a heading. In a dashboard the panel
 * has the heading, so there it is only text.
 */
import { useDashboardPanel } from '@/services/useDashboardPanel'

const tag = useDashboardPanel() ? 'span' : 'h2'
</script>

<style scoped>
/* Text of the toolbar, also with a style sheet of the organisation */
.window-title {
  margin: 0 !important;
  color: inherit !important;
  font: inherit !important;
}
</style>
