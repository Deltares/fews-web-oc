<template>
  <div class="tw:p-4 tw:h-full tw:overflow-auto">
    <div class="tw:flex tw:flex-col tw:gap-4">
      <div class="tw:flex tw:flex-wrap tw:gap-2">
        <UiToggleGroup v-model="embedType" mandatory>
          <UiToggle value="link" icon="mdi-link-variant">
            {{ t('share.link') }}
          </UiToggle>
          <UiToggle value="iframe" icon="mdi-code-tags">
            {{ t('share.iframe') }}
          </UiToggle>
        </UiToggleGroup>
        <UiToggleGroup v-if="routeHasMap" v-model="viewType" mandatory>
          <UiToggle value="map" icon="mdi-map">{{ t('share.map') }}</UiToggle>
          <UiToggle
            value="chart"
            icon="mdi-chart-line"
            :disabled="!routeHasChart"
          >
            {{ t('share.chart') }}
          </UiToggle>
        </UiToggleGroup>
      </div>
      <CopyUrlField :url />
      <div v-if="embedType === 'iframe'" class="tw:flex tw:gap-2">
        <UiNumberField
          v-model="iframeWidth"
          :min="0"
          :step="100"
          label="Width"
          class="tw:flex-1"
        />
        <UiNumberField
          v-model="iframeHeight"
          :min="0"
          :step="100"
          label="Height"
          class="tw:flex-1"
        />
      </div>
    </div>

    <UiCard variant="outlined" class="tw:my-4 tw:overflow-hidden">
      <UiToolbar>
        <UiSwitch
          v-model="applySettings"
          :label="t('share.applySettings')"
          class="tw:ms-3"
        />
      </UiToolbar>
      <template v-if="applySettings">
        <UiDivider decorative />
        <UiList>
          <UiListGroup
            v-for="group in store.groups"
            :key="group.id"
            :title="group.title"
            :prepend-icon="group.icon"
          >
            <li
              v-for="setting in getSettingsByGroup(group.id)"
              :key="setting.id"
            >
              <UserSettingsOneOfMultiple
                v-if="setting.type === 'oneOfMultiple'"
                v-model="setting.value"
                :setting="setting"
                inline
              />

              <UserSettingsBoolean
                v-else-if="setting.type === 'boolean'"
                v-model="setting.value"
                :setting="setting"
                inline
              />
            </li>
          </UiListGroup>
        </UiList>
      </template>
    </UiCard>
  </div>
</template>

<script lang="ts" setup>
import CopyUrlField from './CopyUrlField.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { UiCard } from '@/components/ui/card'
import { UiList, UiListGroup } from '@/components/ui/list'
import { useRoute, useRouter } from 'vue-router'

import UserSettingsBoolean from '@/components/user-settings/UserSettingsBoolean.vue'
import UserSettingsOneOfMultiple from '@/components/user-settings/UserSettingsOneOfMultiple.vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const route = useRoute()
const router = useRouter()
const store = useUserSettingsStore()
const { t } = useI18n()

const applySettings = ref(false)
const embedType = ref<'link' | 'iframe'>('link')
const viewType = ref<'map' | 'chart'>('map')
const settings = ref(store.items.map((item) => ({ ...item })))

function getSettingsByGroup(groupId: string) {
  return settings.value.filter((s) => s.group === groupId)
}

const routeHasMap = computed(() => {
  return (
    typeof route.name === 'string' &&
    route.name.startsWith('TopologySpatialDisplay')
  )
})

const routeHasChart = computed(() => {
  return (
    route.params.locationIds !== undefined ||
    route.params.latitude !== undefined ||
    route.params.longitude !== undefined
  )
})

watch(routeHasChart, (newValue) => {
  if (!newValue && viewType.value === 'chart') {
    viewType.value = 'map'
  }
})

const embedUrl = computed(() => {
  const newRoute = {
    name: route.name,
    params: { ...route.params },
    query: { ...route.query },
  }

  newRoute.params['embed'] = 'embed'

  if (applySettings.value) {
    settings.value.forEach((setting) => {
      if (setting.type === 'boolean') {
        newRoute.query[setting.id] = setting.value ? 'true' : 'false'
      } else if (setting.type === 'oneOfMultiple') {
        newRoute.query[setting.id] = setting.value
      }
    })
  }

  if (
    routeHasMap.value &&
    viewType.value === 'chart' &&
    typeof route.name === 'string'
  ) {
    newRoute.name = route.name.replace(
      'TopologySpatialDisplay',
      'TopologySpatialTimeSeriesDisplay',
    )
  }

  const href = router.resolve(newRoute).href

  return new URL(href, globalThis.location.origin).toString()
})

const iframeWidth = ref<number | null>(600)
const iframeHeight = ref<number | null>(400)

const url = computed(() => {
  switch (embedType.value) {
    case 'link':
      return embedUrl.value
    case 'iframe':
      return `<iframe src="${embedUrl.value}" width="${iframeWidth.value ?? 0}" height="${iframeHeight.value ?? 0}" frameborder="0" allowfullscreen></iframe>`
  }
})
</script>
