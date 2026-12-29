<template>
  <span
    class="tw:whitespace-nowrap"
    :class="{ 'tw:font-semibold tw:text-warning-text': isWarning }"
    ><UiIcon
      v-if="isWarning"
      name="mdi-alert"
      size="sm"
      class="tw:me-1 tw:align-text-bottom"
    />{{ word }}</span
  >
</template>

<script setup lang="ts">
/** A word in front of a line; a warning has an icon and the warning colour */
import UiIcon from '@/components/ui/icon/UiIcon.vue'

defineProps<{ word: string; isWarning?: boolean }>()
</script>
