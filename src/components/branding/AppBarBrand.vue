<template>
  <RouterLink
    :to="to"
    class="weboc-app-bar-brand tw:min-h-(--ui-target-size) tw:text-inherit tw:no-underline tw:flex tw:items-center tw:min-w-0"
    data-testid="app-bar-brand"
  >
    <img
      height="36"
      class="tw:min-w-0 tw:object-contain tw:object-left"
      :src="logoSrc"
      :alt="logoAlt"
    />
    <span
      v-if="showAppNameInAppBar"
      class="weboc-app-bar-brand__name tw:ms-2"
      data-testid="app-bar-name"
      >{{ appName }}</span
    >
  </RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import { appBarLogo, useBranding } from '@/services/useBranding'

defineProps<{ to: RouteLocationRaw }>()

const { t } = useI18n()
const configStore = useConfigStore()
const { appName, appBarLogo: brandLogo, showAppNameInAppBar } = useBranding()

// The branding logo for the app bar background (#2459), the FEWS config
// logo, or Deltares
const logoSrc = computed(() =>
  appBarLogo(brandLogo.value, configStore.general.icons?.logo),
)
// With the name next to it the logo is decorative
const logoAlt = computed(() =>
  showAppNameInAppBar.value ? '' : t('auth.logo', { name: appName.value }),
)
</script>

<style scoped>
/* A wide logo gives way before the controls next to it do */
.weboc-app-bar-brand {
  flex-shrink: 1000;
}

.weboc-app-bar-brand__name {
  font-size: 1.125rem;
  font-weight: 500;
  letter-spacing: normal;
  text-transform: none;
}
</style>
