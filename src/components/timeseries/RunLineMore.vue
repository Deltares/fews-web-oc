<template>
  <span class="tw:flex tw:items-center tw:gap-x-1">
    <template v-if="text">{{ text }}</template>
    <span
      v-for="(warning, index) in warnings"
      :key="index"
      class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1 tw:font-semibold tw:text-on-surface"
      :title="warning"
      :data-testid="probe ? undefined : 'run-line-warning'"
    >
      <UiIcon name="mdi-alert-outline" color="warning" size="sm" />
      <!-- Without room the icon alone; the text stays for readers, with a
           space, or it is one word with what is before it -->
      <span :class="warningText ? '' : 'tw:sr-only'">{{ ` ${warning}` }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
/**
 * What the button to the list of runs shows: "+2 runs", and a warning when
 * a run in the list is not current or when a picked run is not shown.
 */
import UiIcon from '@/components/ui/icon/UiIcon.vue'

defineProps<{
  text?: string
  warnings: string[]
  /** The text of the warnings next to their icon */
  warningText: boolean
  /** The copy for measuring: nothing that tests look for */
  probe?: boolean
}>()
</script>
