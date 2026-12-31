<template>
  <div class="tw:p-4 tw:h-full tw:overflow-auto">
    <div class="tw:flex tw:flex-col tw:gap-4">
      <div class="tw:flex tw:flex-wrap tw:gap-2">
        <UiSegmentedControl
          v-model="embedType"
          :items="embedTypes"
          :label="t('share.shareAs')"
        />
        <UiSegmentedControl
          v-if="routeHasMap"
          v-model="viewType"
          :items="viewTypes"
          :label="t('share.view')"
        />
      </div>
      <div v-if="hasRuns" class="tw:flex tw:flex-col tw:gap-1">
        <UiSegmentedControl
          v-model="linkRuns"
          class="tw:self-start"
          :items="linkRunChoices"
          :label="t('share.runs.label')"
        />
        <div
          ref="runTexts"
          tabindex="-1"
          class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:outline-none"
        >
          <output class="tw:text-sm" data-testid="share-runs">
            <span v-for="text in linkRunTexts" :key="text" class="tw:block">{{
              text
            }}</span>
          </output>
          <UiButton
            v-if="hasRunsFailed"
            :loading="areRunsLoading"
            size="sm"
            variant="outlined"
            @click="retryRuns"
            >{{ t('charts.tryAgain') }}</UiButton
          >
        </div>
      </div>
      <CopyUrlField :url :loading="areRunsLoading" />
      <div v-if="embedType === 'iframe'" class="tw:flex tw:gap-2">
        <UiNumberField
          v-model="iframeWidth"
          :format="{ maximumFractionDigits: 0 }"
          :min="0"
          :step="100"
          :label="t('share.width')"
          class="tw:flex-1"
        />
        <UiNumberField
          v-model="iframeHeight"
          :format="{ maximumFractionDigits: 0 }"
          :min="0"
          :step="100"
          :label="t('share.height')"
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
import {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { UiCard } from '@/components/ui/card'
import { UiList, UiListGroup } from '@/components/ui/list'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'

import UserSettingsBoolean from '@/components/user-settings/UserSettingsBoolean.vue'
import UserSettingsOneOfMultiple from '@/components/user-settings/UserSettingsOneOfMultiple.vue'
import { useRunsOfLink } from '@/services/useRunsOfLink'
import { useUserSettingsStore } from '@/stores/userSettings'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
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

const embedTypes = computed<UiSegmentedItem<'link' | 'iframe'>[]>(() => [
  { value: 'link', label: t('share.link') },
  { value: 'iframe', label: t('share.iframe') },
])
const viewTypes = computed<UiSegmentedItem<'map' | 'chart'>[]>(() => [
  { value: 'map', label: t('share.map') },
  { value: 'chart', label: t('share.chart'), disabled: !routeHasChart.value },
])

const {
  hasRuns,
  choice: linkRuns,
  choices: linkRunChoices,
  texts: linkRunTexts,
  query: runsQuery,
  hasFailed: hasRunsFailed,
  isLoading: areRunsLoading,
  retry: retryRuns,
} = useRunsOfLink(() => route.query)

const runTexts = useTemplateRef<HTMLElement>('runTexts')
// The button goes after an answer: the focus goes to what is said then
watch(hasRunsFailed, async (hasFailed) => {
  if (hasFailed || !runTexts.value?.contains(document.activeElement)) return
  await nextTick()
  if (document.activeElement === document.body) runTexts.value?.focus()
})

const embedUrl = computed(() => {
  // Not a link that does something else than what is said of it
  if (!runsQuery.value) return ''
  const query: LocationQueryRaw = { ...route.query, ...runsQuery.value }
  const newRoute = { name: route.name, params: { ...route.params }, query }

  newRoute.params['embed'] = 'embed'

  if (applySettings.value) {
    settings.value.forEach((setting) => {
      if (setting.type === 'boolean') {
        query[setting.id] = setting.value ? 'true' : 'false'
      } else if (setting.type === 'oneOfMultiple') {
        query[setting.id] = setting.value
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
  if (!embedUrl.value) return ''
  switch (embedType.value) {
    case 'link':
      return embedUrl.value
    case 'iframe':
      return `<iframe src="${embedUrl.value}" width="${iframeWidth.value ?? 0}" height="${iframeHeight.value ?? 0}" frameborder="0" allowfullscreen></iframe>`
  }
})
</script>
