<template>
  <UiBadge v-if="count && count > 0" inline color="info" :content="count">
    <span role="status" class="tw:sr-only">{{ count }}</span>
  </UiBadge>
</template>

<script setup lang="ts">
import UiBadge from '@/components/ui/badge/UiBadge.vue'

defineProps<{ count?: number }>()
</script>
