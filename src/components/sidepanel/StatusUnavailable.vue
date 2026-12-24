<template>
  <div v-if="messages.length" class="tw:flex tw:flex-col tw:gap-1">
    <UiAlert
      v-for="message in messages"
      :key="message"
      type="warning"
      variant="tonal"
      :text="message"
    />
  </div>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'

defineProps<{ messages: string[] }>()
</script>
