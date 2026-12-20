<template></template>

<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { useMap } from '@/services/useMap'
import { useMapIsDark } from '@/services/useMapIsDark'

// Follows the base map on the map container: a map--dark or map--light class
// for elements drawn on the map, and data-theme so the design tokens of the
// built-in MapLibre controls inside it match the base map, not the app theme.
// Custom controls outside the container use MapThemeProvider.vue.
const { map } = useMap()
const isDark = useMapIsDark()

watch(
  isDark,
  (dark) => {
    const container = map?.getContainer()
    if (!container) return
    container.classList.toggle('map--dark', dark)
    container.classList.toggle('map--light', !dark)
    container.dataset.theme = dark ? 'dark' : 'light'
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  const container = map?.getContainer()
  if (container) delete container.dataset.theme
})
</script>
