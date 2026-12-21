<template>
  <UiLayout full-height class="weboc-layout">
    <template #top>
      <UiToolbar
        tag="header"
        ref="appBar"
        color="transparent"
        :style="appBarStyle"
        class="tw:relative"
        :class="{ 'configurator-mode': configuratorMode.isEnabled }"
        data-test-id="app-bar"
        aria-label="Application header"
      >
        <span v-if="configuratorMode.isEnabled" class="tw:sr-only">{{
          t('configurator.modeActive')
        }}</span>
        <UiIconButton
          icon="mdi-menu"
          label="Toggle navigation"
          :aria-expanded="drawer"
          @click="drawer = !drawer"
        />
        <AppBarBrand
          v-if="!isInstalledPWA && mdAndUp"
          :to="{ name: 'Default' }"
        />
        <UiButton
          prepend-icon="mdi-magnify"
          aria-label="Search"
          :title="isMac ? 'Search ⌘+K' : 'Search Ctrl+K'"
          :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
          @click="showSearchDialog = !showSearchDialog"
        >
          <span v-if="!mobile">Search</span>
        </UiButton>
        <div id="app-bar-content-start" />
        <div
          class="tw:flex tw:items-center tw:min-w-0"
          id="app-bar-content-center"
        />
        <template #append>
          <div id="app-bar-content-end" />
          <TimeControlMenu />
          <UserSettingsMenu />
          <LoginComponent v-if="configManager.authenticationIsEnabled" />
        </template>
      </UiToolbar>
    </template>
    <NavigationDrawer v-model="drawer" :rail="useRail">
      <template #prepend="{ rail }">
        <div v-if="shouldRenderInfoMenu">
          <RouterLink
            v-for="item in configStore.activeComponents"
            :key="item.title"
            :to="item.to"
            :aria-label="item.title"
            class="tw:flex tw:items-center tw:gap-3 tw:text-inherit tw:no-underline tw:px-4 tw:py-2 tw:hover:bg-(--ui-surface-light)"
            active-class="tw:bg-(--ui-surface-light)"
          >
            <UiIcon :name="item.icon" size="1.5em" />
            <span v-if="!rail">{{ item.title }}</span>
          </RouterLink>
        </div>
        <div v-else-if="configStore.activeComponents.length > 1" class="tw:p-2">
          <div v-if="!rail" class="tw:text-xs">{{ t('layout.switchTo') }}</div>
          <UiMenu>
            <UiMenuTrigger
              variant="tonal"
              aria-label="Switch topology group"
              class="tw:w-full"
            >
              <UiIcon
                :name="
                  activeComponent?.icon ?? toCharacterIcon(currentItemTitle)
                "
              />
              <template v-if="!rail"
                >{{ currentItemTitle }}<UiIcon name="mdi-chevron-right" />
              </template>
            </UiMenuTrigger>
            <UiMenuContent>
              <UiMenuItem
                v-for="item in configStore.activeComponents"
                :key="item.title"
                @select="$router.push(item.to)"
              >
                <UiIcon :name="item.icon" />{{ item.title }}</UiMenuItem
              >
            </UiMenuContent>
          </UiMenu>
        </div>
        <div
          id="web-oc-toolbar-target"
          class="tw:flex tw:p-2 tw:bg-(--ui-surface-light)"
        />
      </template>
      <template #append="{ rail }">
        <UiDivider />
        <div class="tw:flex tw:items-center tw:justify-between tw:p-2">
          <UiMenu>
            <UiMenuTrigger aria-label="Help">
              <UiIcon name="mdi-help-circle-outline" />
            </UiMenuTrigger>
            <UiMenuContent side="top">
              <UiMenuItem
                v-for="item in helpMenu?.url"
                :key="item.name"
                @select="item.url && openHelp(item.url)"
                >{{ item.name }}<UiIcon name="mdi-open-in-new" />
              </UiMenuItem>
              <UiMenuItem
                v-for="item in helpMenu?.path"
                :key="item.name"
                @select="
                  $router.push({
                    name: 'HtmlDisplay',
                    params: { path: item.path },
                  })
                "
                >{{ item.name }}</UiMenuItem
              >
              <UiMenuItem @select="$router.push({ name: 'About' })">{{
                t('layout.about')
              }}</UiMenuItem>
            </UiMenuContent>
          </UiMenu>
          <UiButton
            v-if="!rail && configuratorMode.isEnabled"
            size="sm"
            :prepend-icon="
              showCommitHash ? 'mdi-source-commit' : 'mdi-tag-outline'
            "
            @click="showHash = !showHash"
            >{{ versionString }}</UiButton
          >
          <span v-else-if="!rail" class="tw:text-xs">{{ versionString }}</span>
        </div>
      </template>
    </NavigationDrawer>
    <UiMain id="main">
      <div class="tw:flex tw:h-full tw:min-h-0">
        <div class="tw:flex-1 tw:overflow-hidden">
          <Suspense>
            <router-view />
          </Suspense>
        </div>
        <div
          class="tw:h-full tw:border-s tw:border-(--ui-border)"
          id="main-side-panel"
        />
      </div>
      <StartupDialog />
      <SearchDialog v-model="showSearchDialog" />
    </UiMain>
  </UiLayout>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiLayout from '@/components/ui/layout/UiLayout.vue'
import UiMain from '@/components/ui/layout/UiMain.vue'
import {
  UiMenu,
  UiMenuTrigger,
  UiMenuContent,
  UiMenuItem,
} from '@/components/ui/menu'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  computed,
  effectScope,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import NavigationDrawer from './NavigationDrawer.vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '../stores/config.ts'
import { useRoute } from 'vue-router'
import LoginComponent from '../views/auth/LoginComponent.vue'
import UserSettingsMenu from '../components/user-settings/UserSettingsMenu.vue'
import TimeControlMenu from '../components/time-control/TimeControlMenu.vue'
import StartupDialog from '@/components/dialog/StartupDialog.vue'
import SearchDialog from '@/components/dialog/SearchDialog.vue'
import AppBarBrand from '@/components/branding/AppBarBrand.vue'
import { useAppBarStyle } from '@/components/branding/useAppBarStyle'

import { configManager } from '@/services/application-config'
import { version } from '@/../package.json'
import { toCharacterIcon } from '@/lib/icons/index.ts'
import { useUserSettingsStore } from '@/stores/userSettings.ts'
import { useCustomStyleSheet } from '@/services/useCustomStyleSheet/index.ts'
import { useSharedRequestHistoryTracker } from '@/services/useSharedRequestHistory'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'

const configStore = useConfigStore()
const settings = useUserSettingsStore()
const configuratorMode = useConfiguratorModeStore()
const { t } = useI18n()

const { mobile, mdAndUp, canHover } = useBreakpoints()

const drawer = ref(!mobile.value)

function openHelp(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
const showSearchDialog = ref(false)

const route = useRoute()
watch(
  () => route.fullPath,
  () => {
    if (mobile.value) drawer.value = false
  },
)

const isInstalledPWA = globalThis.matchMedia(
  '(display-mode: standalone)',
).matches
// Track shared requests only while the configurator mode is enabled.
let sharedRequestTrackerScope: ReturnType<typeof effectScope> | undefined
watch(
  () => configuratorMode.isEnabled,
  (enabled) => {
    if (enabled && !sharedRequestTrackerScope) {
      sharedRequestTrackerScope = effectScope()
      sharedRequestTrackerScope.run(useSharedRequestHistoryTracker)
    } else if (!enabled && sharedRequestTrackerScope) {
      sharedRequestTrackerScope.stop()
      sharedRequestTrackerScope = undefined
    }
  },
  { immediate: true },
)
onUnmounted(() => sharedRequestTrackerScope?.stop())

const showHash = ref(false)
const appBar = useTemplateRef('appBar')
// The app bar colour of the custom style sheet or the branding
const { style: appBarStyle, update: updateAppBarStyles } =
  useAppBarStyle(appBar)

const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform)

function onGlobalKeydown(event: KeyboardEvent): void {
  const modifierPressed = isMac ? event.metaKey : event.ctrlKey

  if (modifierPressed && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    showSearchDialog.value = !showSearchDialog.value
  }
}

onMounted(() => {
  document.addEventListener('keydown', onGlobalKeydown)
})
onUnmounted(() => document.removeEventListener('keydown', onGlobalKeydown))

useCustomStyleSheet({ onload: updateAppBarStyles })

const activeComponent = computed(() => configStore.getComponentByRoute(route))
const currentItemTitle = computed(
  () =>
    activeComponent.value?.title ??
    (route.matched[0]?.meta?.title as string | undefined) ??
    '',
)

// The commit hash is a system detail, only shown in configurator mode.
const showCommitHash = computed(
  () => configuratorMode.isEnabled && showHash.value,
)

const versionString = computed(() => {
  if (showCommitHash.value && !__GIT_TAG__) {
    return __GIT_HASH__
  }
  return version
})

const helpMenu = computed(() => configStore.general.helpMenu)

const shouldRenderInfoMenu = computed(() => {
  const currentRoute = route.matched[0]
  if (currentRoute === undefined) return false
  return !currentRoute.meta?.sidebar
})

// The rail only shows the labels on hover, so without hover (touch) the full
// drawer is shown
const useRail = computed(
  () =>
    settings.get('ui.sidebar-style')?.value === 'minimal' &&
    !mobile.value &&
    canHover.value,
)
</script>

<style>
/* Same diagonal stripes as editable cells in the time series table, but
   semi-transparent so the configured app bar colour and image remain visible.
   The stripes use the text colour of the app bar so they contrast with any
   configured background colour. */
.configurator-mode::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    45deg,
    transparent 0px,
    transparent 12.73px,
    color-mix(in srgb, currentColor 5%, transparent) 12.73px,
    color-mix(in srgb, currentColor 5%, transparent) 25.46px
  );
}

html,
body {
  margin: 0px;
  overflow-y: auto !important;
  height: 100%;
}

#app,
.weboc-layout {
  height: 100%;
  overflow: hidden;
}

#web-oc-toolbar-target:empty {
  display: none !important;
}
</style>
