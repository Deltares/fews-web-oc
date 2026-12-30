<template>
  <Suspense>
    <template #default>
      <component
        class="tw:h-full"
        :is="layoutComponent"
        :key="permissionsStore.excludedPermissionsKey"
      ></component>
    </template>
    <template #fallback>
      <span>{{ $t('layout.loading') }}</span>
    </template>
  </Suspense>
  <Alerts />
  <UiToastRegion />
  <DownloadDisclaimerDialog />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, watchEffect } from 'vue'
import DefaultLayout from './layouts/DefaultLayout.vue'
import EmptyLayout from './layouts/EmptyLayout.vue'
import Alerts from '@/components/general/Alerts.vue'
import UiToastRegion from '@/components/ui/toast/UiToastRegion.vue'
import DownloadDisclaimerDialog from '@/components/download/DownloadDisclaimerDialog.vue'

import { useRoute } from 'vue-router'
import { useConfigStore } from '@/stores/config.ts'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { useUserSettingsStore } from './stores/userSettings'
import { useThemeFromUserSettings } from './services/useTheme/userSettings'
import { useDensityFromUserSettings } from './services/useDensity/userSettings'
import { useShapeFromUserSettings } from './services/useShape/userSettings'
import { usePresetFromUserSettings } from './services/usePreset/userSettings'
import { useDocumentDimmingFromUserSettings } from './services/useDocumentPaper/userSettings'
import { useTaskRunMonitorStore } from './stores/taskRunMonitor'
import { useWhatIfRunsStore } from './stores/whatIfRuns'
import { useSystemTimeStore } from './stores/systemTime'
import { useTimeOfAddress } from './services/useDisplayTime'
import { usePeriodInAddress } from './services/usePeriodInAddress'
import { usePickedRunsInAddress } from './services/usePickedRunsInAddress'

import '@/assets/fews-flags.css'
import { useBaseMapsStore } from './stores/baseMaps'
import {
  convertBaseMapToUserSetting,
  getBaseMapsFromConfig,
} from './lib/basemap'
import { MapLayerConfig } from '@deltares/fews-pi-requests'
import { usePermissionsStore } from './stores/permissions'
import { configManager } from './services/application-config'
import { useIsEmbedded } from './services/useIsEmbedded'
import { usePageAnnouncement } from './services/usePageAnnouncement'
import { usePageMetadata } from './services/usePageMetadata'
import { usePageName } from './services/usePageName'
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
// Follows the scenarios that were sent, also while their form is not open.
useWhatIfRunsStore()
const permissionsStore = usePermissionsStore()
// Initialise FEWS system time authority.
useSystemTimeStore()
const areSettingsLoaded = ref(false)
usePeriodInAddress(areSettingsLoaded)
usePickedRunsInAddress()
useTimeOfAddress()

async function loadSettings() {
  try {
    await userSettingsStore.initializeWithWebResources()
    // What follows the settings, such as the time zone, is set after this
    await nextTick()
  } finally {
    areSettingsLoaded.value = true
  }
}

onMounted(() => {
  void loadSettings()

  // Process mapLayerConfig if already loaded by router bootstrap.
  // The router loads the config before App.vue mounts, so we need to
  // explicitly call updateUserSettingBaseMaps() here rather than relying
  // on the watcher, which only triggers on CHANGES, not initial values.
  if (configStore.general.mapLayerConfig) {
    updateUserSettingBaseMaps(configStore.general.mapLayerConfig)
  }
})

const isEmbedded = useIsEmbedded()

const layoutComponent = computed(() => {
  if (isEmbedded.value) return EmptyLayout

  switch (route.meta.layout) {
    case 'EmptyLayout':
      return EmptyLayout
    case 'DefaultLayout':
    default:
      return DefaultLayout
  }
})

const page = usePageName()
usePageMetadata(() => configStore.general, {
  pageName: page.name,
  isEmbedded,
})
usePageAnnouncement(page, isEmbedded)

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
// The density is applied to <html> by syncDensity in main.ts
useDensityFromUserSettings()
// The shape is applied to <html> by syncShape in main.ts
useShapeFromUserSettings()
// The preset is applied to <html> by syncPreset in main.ts
usePresetFromUserSettings()
useDocumentDimmingFromUserSettings()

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
</script>
