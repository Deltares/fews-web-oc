<template>
  <UiThemeProvider :theme="isDark ? 'dark' : 'light'">
    <slot />
  </UiThemeProvider>
</template>

<script setup lang="ts">
/**
 * Gives map controls the theme of the base map instead of the application
 * theme, so they stay readable on a dark map in a light app and the other way
 * around. Panels and menus they open render in place and follow too. The
 * built-in MapLibre controls get the same theme from MapTheme.vue. Use it
 * inside the map (MapComponent's slot), where useMap is available.
 */
import UiThemeProvider from '@/components/ui/theme/UiThemeProvider.vue'
import { useMapIsDark } from '@/services/useMapIsDark'

const isDark = useMapIsDark()
</script>
