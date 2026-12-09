<template>
  <div>
    <v-card class="home-card">
      <v-card-title class="d-flex align-center">
        {{ branding.appName ?? configStore.general.title ?? DEFAULT_APP_NAME }}
      </v-card-title>
      <v-card-text class="pa-0">
        <v-alert
          v-if="configStore.activeComponents.length === 0"
          type="error"
          variant="tonal"
          class="ma-4"
        >
          Unfortunately, you do not have access
          <UiIcon name="mdi-emoticon-sad-outline" size="1.5em" />
        </v-alert>

        <!-- WebOC -->
        <div class="px-4 py-3">
          <div class="d-flex align-center">
            <UiIcon name="mdi-application-outline" size="1.5em" class="mr-3" />
            <span class="text-body-1"> FEWS WebOC </span>
            <v-spacer />
            <div class="d-flex flex-wrap justify-end ga-2">
              <v-chip size="small" prepend-icon="mdi-tag-outline">
                {{ version }}
              </v-chip>

              <v-chip
                v-if="commitHash !== ''"
                size="small"
                prepend-icon="mdi-source-commit"
              >
                {{ commitHash }}
              </v-chip>

              <v-chip
                v-if="commitHash !== ''"
                size="small"
                prepend-icon="mdi-package-variant-closed"
              >
                {{ buildDate }}
              </v-chip>
            </div>
          </div>
        </div>
        <v-divider />
        <!-- Web Service -->
        <div class="px-4 py-3">
          <div class="d-flex align-center">
            <UiIcon name="mdi-server-outline" size="1.5em" class="mr-3" />
            <span class="text-body-1"> FEWS Web Services </span>
            <v-spacer />
            <div class="d-flex flex-wrap justify-end ga-2">
              <v-chip size="small" prepend-icon="mdi-tag-outline">
                {{ webServiceVersion.implementation }}
              </v-chip>
              <v-chip size="small" prepend-icon="mdi-package-variant-closed">
                #{{ webServiceVersion.buildNumber }}
              </v-chip>
              <v-chip
                v-if="webServiceVersion.buildType === 'development'"
                size="small"
                prepend-icon="mdi-source-branch"
              >
                development
              </v-chip>
            </div>
          </div>
          <ConfiguratorOnly>
            <div class="text-body-1 ml-8 mt-2">
              <a :href="webServiceUrl" target="_blank">
                {{ webServiceUrl }}
              </a>
            </div>
          </ConfiguratorOnly>
        </div>
        <!-- Excluded permissions remain in effect outside configurator mode, so
           the control stays visible until they are reset. -->
        <template v-if="configuratorMode.isEnabled || hasExcludedPermissions">
          <v-divider />
          <ExcludedPermissionsControl />
        </template>
        <ConfiguratorOnly>
          <MicroFrontendOverview />
        </ConfiguratorOnly>
      </v-card-text>
    </v-card>
    <div class="qr-code-section d-flex align-center ga-4 py-4">
      <QrCode :value="webOcUrl" :size="128" class="flex-shrink-0" />
      <div>
        <div class="text-body-1">{{ t('about.qrCodeTitle') }}</div>
        <div class="text-body-2 text-medium-emphasis">
          {{ t('about.qrCodeDescription', { url: webOcUrl }) }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { version as packageVersion } from '../../package.json'
import { PiWebserviceProvider, Version } from '@deltares/fews-pi-requests'
import { useConfigStore } from '../stores/config.ts'
import { configManager } from '@/services/application-config'
import { DEFAULT_APP_NAME, useBranding } from '@/services/useBranding'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'

import ExcludedPermissionsControl from '@/components/permissions/ExcludedPermissionsControl.vue'
import MicroFrontendOverview from '@/components/microfrontend/MicroFrontendOverview.vue'
import QrCode from '@/components/general/QrCode.vue'
import ConfiguratorOnly from '@/components/configurator/ConfiguratorOnly.vue'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'
import { usePermissionsStore } from '@/stores/permissions'

// The same title as the browser tab, see usePageMetadata
const { config: branding } = useBranding()
const { t } = useI18n()
const configuratorMode = useConfiguratorModeStore()
const permissionsStore = usePermissionsStore()
const hasExcludedPermissions = computed(
  () => permissionsStore.excludedPermissionIds.length > 0,
)
const webOcUrl = `${globalThis.location.origin}${import.meta.env.BASE_URL}`
const webServiceUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const version = ref(packageVersion)
const commitHash = __GIT_TAG__ ? '' : __GIT_HASH__
const buildDate = new Date(__BUILD_DATE__).toISOString()

const webServiceVersion = ref<Version>({
  implementation: '',
  buildType: '',
  buildNumber: '',
  buildTime: '',
})
const configStore = useConfigStore()

onMounted(async () => {
  const webServiceProvider = new PiWebserviceProvider(webServiceUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  webServiceVersion.value = await (
    await webServiceProvider.getVersion()
  ).version
})
</script>

<style scoped>
.home-card {
  margin: auto;
  margin-top: 5%;
  width: 800px;
  max-width: 100%;
  height: fit-content !important;
}

/* Aligned with the card above. */
.qr-code-section {
  margin: auto;
  width: 800px;
  max-width: 100%;
}
</style>
