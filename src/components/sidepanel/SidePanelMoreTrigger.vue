<template>
  <!-- With marks the button grows: they are next to the chevron, not over it -->
  <UiMenuTrigger
    :aria-label="label"
    :aria-description="status?.description"
    :icon="!marked"
    class="tw:group"
    :class="marked && 'tw:gap-0.5! tw:px-1!'"
    ><UiIcon
      name="mdi-chevron-down"
      class="tw:group-aria-expanded:rotate-180" /><SidePanelStatusMarks
      :status="status"
      inline
  /></UiMenuTrigger>
</template>

<script setup lang="ts">
/** The button of the side panels that have no button of their own. */
import { computed } from 'vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiMenuTrigger } from '@/components/ui/menu'
import type { SidePanelStatus } from '@/services/useSidePanelStatus'
import SidePanelStatusMarks from './SidePanelStatusMarks.vue'

const props = defineProps<{ label: string; status?: SidePanelStatus }>()

const marked = computed(
  () => !!props.status && (props.status.count > 0 || props.status.unavailable),
)
</script>
