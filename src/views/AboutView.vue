<template>
  <div>
    <UiCard class="home-card">
      <UiCardTitle class="tw:flex tw:items-center">
        {{ branding.appName ?? configStore.general.title ?? DEFAULT_APP_NAME }}
      </UiCardTitle>
      <UiCardText class="tw:p-0">
        <UiAlert
          v-if="configStore.activeComponents.length === 0"
          type="error"
          variant="tonal"
          class="tw:m-4"
        >
          Unfortunately, you do not have access
          <UiIcon name="mdi-emoticon-sad-outline" size="1.5em" />
        </UiAlert>

        <!-- WebOC -->
        <div class="tw:px-4 tw:py-3">
          <div class="tw:flex tw:items-center">
            <UiIcon
              name="mdi-application-outline"
              size="1.5em"
              class="tw:mr-3"
            />
            <span class="tw:text-base"> FEWS WebOC </span>
            <UiSpacer />
            <div class="tw:flex tw:flex-wrap tw:justify-end tw:gap-2">
              <UiChip prepend-icon="mdi-tag-outline">
                {{ version }}
              </UiChip>

              <UiChip v-if="commitHash !== ''" prepend-icon="mdi-source-commit">
                {{ commitHash }}
              </UiChip>

              <UiChip
                v-if="commitHash !== ''"
                prepend-icon="mdi-package-variant-closed"
              >
                {{ formatDisplayDate(buildDate, 'dateTime') }}
              </UiChip>
            </div>
          </div>
        </div>
        <UiDivider />
        <!-- Web Service -->
        <div class="tw:px-4 tw:py-3">
          <div class="tw:flex tw:items-center">
            <UiIcon name="mdi-server-outline" size="1.5em" class="tw:mr-3" />
            <span class="tw:text-base"> FEWS Web Services </span>
            <UiSpacer />
            <div class="tw:flex tw:flex-wrap tw:justify-end tw:gap-2">
              <UiChip prepend-icon="mdi-tag-outline">
                {{ webServiceVersion.implementation }}
              </UiChip>
              <UiChip prepend-icon="mdi-package-variant-closed">
                #{{ webServiceVersion.buildNumber }}
              </UiChip>
              <UiChip
                v-if="webServiceVersion.buildType === 'development'"
                prepend-icon="mdi-source-branch"
              >
                development
              </UiChip>
            </div>
          </div>
          <ConfiguratorOnly>
            <div class="tw:text-base tw:ml-8 tw:mt-2">
              <a :href="webServiceUrl" target="_blank">
                {{ webServiceUrl }}
              </a>
            </div>
          </ConfiguratorOnly>
        </div>
        <!-- Excluded permissions remain in effect outside configurator mode, so
           the control stays visible until they are reset. -->
        <template v-if="configuratorMode.isEnabled || hasExcludedPermissions">
          <UiDivider />
          <ExcludedPermissionsControl />
        </template>
        <ConfiguratorOnly>
          <MicroFrontendOverview />
        </ConfiguratorOnly>
      </UiCardText>
    </UiCard>
    <div class="qr-code-section tw:flex tw:items-center tw:gap-4 tw:py-4">
      <QrCode :value="webOcUrl" :size="128" class="tw:shrink-0" />
      <div>
        <div class="tw:text-base">{{ t('about.qrCodeTitle') }}</div>
        <div class="tw:text-sm tw:text-muted">
          {{ t('about.qrCodeDescription', { url: webOcUrl }) }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiCardTitle from '@/components/ui/card/UiCardTitle.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'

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
const buildDate = new Date(__BUILD_DATE__)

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
  height: fit-content;
}

/* Aligned with the card above. */
.qr-code-section {
  margin: auto;
  width: 800px;
  max-width: 100%;
}
</style>
