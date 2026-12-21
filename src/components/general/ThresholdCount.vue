<template>
  <UiBadge v-if="count && count > 0" inline color="info" :content="count">
    <output class="tw:sr-only">{{ count }}</output>
  </UiBadge>
</template>

<script setup lang="ts">
import UiBadge from '@/components/ui/badge/UiBadge.vue'

defineProps<{ count?: number }>()
</script>
