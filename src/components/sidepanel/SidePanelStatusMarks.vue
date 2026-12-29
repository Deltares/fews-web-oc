<template>
  <UiCountBadge
    v-if="status"
    :count="status.count"
    :quiet="status.quiet"
    :color="status.color"
    :inline="inline"
  />
  <span
    v-if="status?.unavailable"
    aria-hidden="true"
    data-testid="status-unavailable"
    class="tw:inline-flex tw:rounded-full tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:pointer-events-none"
    :class="!inline && 'tw:absolute tw:bottom-0 tw:start-0'"
  >
    <UiIcon name="mdi-help-circle" size="14" />
  </span>
</template>

<script setup lang="ts">
/** What a side panel button shows about its status. */
import UiCountBadge from '@/components/ui/badge/UiCountBadge.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { SidePanelStatus } from '@/services/useSidePanelStatus'

defineProps<{ status?: SidePanelStatus; inline?: boolean }>()
</script>
