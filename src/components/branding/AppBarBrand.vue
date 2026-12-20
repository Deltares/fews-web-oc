<template>
  <v-btn :to="to" class="weboc-app-bar-brand" data-testid="app-bar-brand">
    <img height="36px" :src="logoSrc" :alt="logoAlt" />
    <span
      v-if="showAppNameInAppBar"
      class="weboc-app-bar-brand__name ms-2"
      data-testid="app-bar-name"
      >{{ appName }}</span
    >
  </v-btn>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useConfigStore } from '@/stores/config'
import { appBarLogo, useBranding } from '@/services/useBranding'

defineProps<{ to: RouteLocationRaw }>()

const configStore = useConfigStore()
const { appName, appBarLogo: brandLogo, showAppNameInAppBar } = useBranding()

// The branding logo for the app bar background (#2459), the FEWS config
// logo, or Deltares
const logoSrc = computed(() =>
  appBarLogo(brandLogo.value, configStore.general.icons?.logo),
)
// With the name next to it the logo is decorative
const logoAlt = computed(() =>
  showAppNameInAppBar.value ? '' : `${appName.value} logo`,
)
</script>

<style scoped>
.weboc-app-bar-brand__name {
  font-size: 1.125rem;
  font-weight: 500;
  letter-spacing: normal;
  text-transform: none;
}
</style>
