<template>
  <div class="keyboard-hint">
    <kbd v-for="key in keys" :key="key">{{ key }}</kbd>
    <span class="ms-1">{{ label }}</span>
  </div>
</template>

<script setup lang="ts">
interface Props {
  keys: string[]
  label: string
}
defineProps<Props>()
</script>

<style scoped>
.keyboard-hint {
  display: flex;
  align-items: center;
  gap: 2px;
}
</style>
