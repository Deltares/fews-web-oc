<template>
  <UiBadge
    v-if="count && count > 0"
    inline
    color="info"
    :content="count"
    :label="String(count)"
    role="status"
  />
</template>

<script setup lang="ts">
import UiBadge from '@/components/ui/badge/UiBadge.vue'

defineProps<{ count?: number }>()
</script>
