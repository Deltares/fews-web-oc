<template>
  <Suspense>
    <template #default>
      <component
        style="height: 100%"
        :is="layoutComponent"
        :key="permissionsStore.excludedPermissionsKey"
      ></component>
    </template>
    <template #fallback>
      <span>Loading...</span>
    </template>
  </Suspense>
  <Alerts />
  <DownloadDisclaimerDialog />
</template>

<script setup lang="ts">
import { computed, onMounted, watch, watchEffect } from 'vue'
import DefaultLayout from './layouts/DefaultLayout.vue'
import EmptyLayout from './layouts/EmptyLayout.vue'
import Alerts from '@/components/general/Alerts.vue'
import DownloadDisclaimerDialog from '@/components/download/DownloadDisclaimerDialog.vue'

import { useRoute } from 'vue-router'
import { useConfigStore } from '@/stores/config.ts'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { useUserSettingsStore } from './stores/userSettings'
import { useThemeFromUserSettings } from './services/useTheme/userSettings'
import { useDensityFromUserSettings } from './services/useDensity/userSettings'
import { useShapeFromUserSettings } from './services/useShape/userSettings'
import { usePresetFromUserSettings } from './services/usePreset/userSettings'
import { useTaskRunMonitorStore } from './stores/taskRunMonitor'
import { useSystemTimeStore } from './stores/systemTime'

import '@/assets/fews-flags.css'
import { useBaseMapsStore } from './stores/baseMaps'
import {
  convertBaseMapToUserSetting,
  getBaseMapsFromConfig,
} from './lib/basemap'
import { MapLayerConfig } from '@deltares/fews-pi-requests'
import { usePermissionsStore } from './stores/permissions'
import { configManager } from './services/application-config'
import { usePageMetadata } from './services/usePageMetadata'
import {
  i18n,
  loadWebResourcesTranslations,
  resolveLocaleSetting,
  setI18nLanguage,
} from './plugins/i18n'

const route = useRoute()
const configStore = useConfigStore()
const userSettingsStore = useUserSettingsStore()

// Initialise task run monitoring and permissions store.
useTaskRunMonitorStore()
const permissionsStore = usePermissionsStore()
// Initialise FEWS system time authority.
useSystemTimeStore()

onMounted(() => {
  userSettingsStore.initializeWithWebResources()

  // Process mapLayerConfig if already loaded by router bootstrap.
  // The router loads the config before App.vue mounts, so we need to
  // explicitly call updateUserSettingBaseMaps() here rather than relying
  // on the watcher, which only triggers on CHANGES, not initial values.
  if (configStore.general.mapLayerConfig) {
    updateUserSettingBaseMaps(configStore.general.mapLayerConfig)
  }
})

const layoutComponent = computed(() => {
  if (globalThis.location.href.includes('/embed/')) {
    return EmptyLayout
  }

  switch (route.meta.layout) {
    case 'EmptyLayout':
      return EmptyLayout
    case 'DefaultLayout':
    default:
      return DefaultLayout
  }
})

usePageMetadata(() => configStore.general)

watch(
  () => configStore.general.mapLayerConfig,
  () => {
    if (configStore.general.mapLayerConfig) {
      updateUserSettingBaseMaps(configStore.general.mapLayerConfig)
    }
  },
)

const settings = useUserSettingsStore()

const baseMapsStore = useBaseMapsStore()

function updateUserSettingBaseMaps(config: MapLayerConfig) {
  const baseMaps = getBaseMapsFromConfig(config)
  baseMapsStore.setBaseMaps(baseMaps)

  if (config.defaultDarkModeMapLayerId) {
    baseMapsStore.defaultDarkId = config.defaultDarkModeMapLayerId
  }

  if (config.defaultLightModeMapLayerId) {
    baseMapsStore.defaultLightId = config.defaultLightModeMapLayerId
  }

  const settingItems = baseMapsStore.allBaseMaps.map(
    convertBaseMapToUserSetting,
  )
  settings.updateSettingItems('ui.map.theme', settingItems)
}

// The theme is applied to <html> and Vuetify by syncTheme in main.ts
useThemeFromUserSettings()
// The density is applied to <html> by syncDensity in main.ts. ui.scale below
// zooms the whole page on top of it, see docs/adr/0001-ui-component-library.md
useDensityFromUserSettings()
// The shape is applied to <html> by syncShape in main.ts
useShapeFromUserSettings()
// The preset is applied to <html> by syncPreset in main.ts
usePresetFromUserSettings()

watch(
  () => userSettingsStore.get('ui.locale')?.value,
  async (localeSetting) => {
    if (typeof localeSetting !== 'string') return
    const locale = resolveLocaleSetting(
      localeSetting,
      configManager.getWithDefault('VITE_I18N_LOCALE', 'en-GB'),
    )
    if (locale === i18n.global.locale.value) return

    await setI18nLanguage(i18n, locale)
    await loadWebResourcesTranslations(locale)
  },
  { immediate: true },
)

watchEffect(() => {
  const timeZoneSetting = userSettingsStore.get('ui.timeZone')?.value
  setDisplayTimeZone(
    typeof timeZoneSetting === 'string' ? timeZoneSetting : SYSTEM_TIME_ZONE,
  )
})

watchEffect(() => {
  const setting = userSettingsStore.get('ui.scale')
  const uiScale =
    setting?.type === 'oneOfMultiple' &&
    typeof setting.value === 'string' &&
    setting.items.some((item) => item.value === setting.value)
      ? setting.value
      : '1'
  applyUiScale(uiScale)
})

function applyUiScale(value: string): void {
  document.body.style.zoom = value
}
</script>

<style>
.v-table--fixed-header > .v-table__wrapper > table > thead > tr > th {
  border-bottom: 0 !important;
  position: sticky;
  top: 0;
  z-index: 2;
}

.pointer-events-none {
  pointer-events: none;
}
</style>
