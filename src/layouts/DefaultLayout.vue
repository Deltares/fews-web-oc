<template>
  <UiLayout
    full-height
    class="weboc-layout"
    :data-layout="layout"
    :data-low="isLow ? '' : undefined"
  >
    <template #top>
      <SkipLink target="main" />
      <UiToolbar
        tag="header"
        ref="appBar"
        color="transparent"
        :style="appBarStyle"
        class="tw:relative weboc-app-bar"
        :class="{ 'configurator-mode': configuratorMode.isEnabled }"
        data-test-id="app-bar"
        :aria-label="t('layout.header')"
      >
        <span v-if="configuratorMode.isEnabled" class="tw:sr-only">{{
          t('configurator.modeActive')
        }}</span>
        <UiIconButton
          ref="navigationToggle"
          icon="mdi-menu"
          :label="t('layout.toggleNavigation')"
          :aria-expanded="navigationExpanded"
          @click="toggleNavigation"
        />
        <!-- On small and low screens the logo is at the top of the navigation -->
        <AppBarBrand
          v-if="!isInstalledPWA && !hasSmallBar"
          :to="{ name: 'Default' }"
        />
        <UiButton
          v-if="!hasSmallBar"
          class="app-bar-search"
          prepend-icon="mdi-magnify"
          :aria-label="t('layout.search')"
          :title="`${t('layout.search')} ${searchShortcutText}`"
          :aria-keyshortcuts="searchShortcutAria"
          @click="showSearchDialog = !showSearchDialog"
        >
          <span>{{
            framed ? t('search.searchLocation') : t('layout.search')
          }}</span>
          <kbd v-if="framed && searchShortcutText" aria-hidden="true">{{
            searchShortcutText
          }}</kbd>
          <ShortcutBadge shortcut="global.search" />
        </UiButton>
        <div class="app-bar-node-controls">
          <div
            id="app-bar-content-start"
            class="tw:flex tw:items-center tw:min-w-0"
          />
          <div
            id="app-bar-content-center"
            class="tw:flex tw:items-center tw:min-w-0"
          />
          <!-- A view with a title of its own replaces this one -->
          <span v-if="xs" class="app-bar-title">{{ currentItemTitle }}</span>
        </div>
        <template #append>
          <UiIconButton
            v-if="hasSmallBar"
            icon="mdi-magnify"
            :label="t('layout.search')"
            :aria-keyshortcuts="mobile ? undefined : searchShortcutAria"
            @click="showSearchDialog = !showSearchDialog"
          >
            <ShortcutBadge v-if="!mobile" shortcut="global.search" />
          </UiIconButton>
          <div id="app-bar-content-end" class="tw:flex tw:items-center" />
          <ConnectionMark />
          <TimeControlMenu v-model:open="showTimeControl" :no-activator="xs" />
          <UserSettingsMenu
            v-model:open="showSettings"
            :no-activator="mobile"
          />
          <AppBarMenu
            v-if="mobile"
            :items="appBarMenuItems"
            :show-time="xs"
            @open-time="showTimeControl = true"
            @open-settings="showSettings = true"
          />
          <LoginComponent v-else-if="configManager.authenticationIsEnabled" />
        </template>
      </UiToolbar>
    </template>
    <NavigationDrawer v-model="drawer" :mode="shownNavigation">
      <template #prepend="{ rail }">
        <!-- In the colours of the app bar, which the logo is made for -->
        <div
          v-if="hasSmallBar && !isInstalledPWA && shownNavigation !== 'rail'"
          class="weboc-app-bar weboc-drawer-brand"
          :style="appBarStyle"
        >
          <AppBarBrand :to="{ name: 'Default' }" @click="drawer = false" />
        </div>
        <div v-if="shouldRenderInfoMenu">
          <RouterLink
            v-for="item in configStore.activeComponents"
            :key="item.title"
            :to="item.to"
            :aria-label="item.title"
            class="tw:flex tw:min-h-(--ui-target-size) tw:items-center tw:gap-3 tw:text-inherit tw:no-underline weboc-drawer-link tw:px-4 tw:py-2 tw:hover:bg-(--ui-surface-light)"
            active-class="tw:bg-(--ui-surface-light)"
          >
            <UiIcon :name="item.icon" size="1.5em" />
            <span v-if="!rail">{{ item.title }}</span>
          </RouterLink>
        </div>
        <div
          v-else-if="configStore.activeComponents.length > 1"
          class="weboc-drawer-switch tw:p-2"
          :class="framed && 'weboc-drawer-header'"
        >
          <div v-if="!rail && !framed" class="tw:text-xs">
            {{ t('layout.switchTo') }}
          </div>
          <UiMenu>
            <UiMenuTrigger
              :variant="framed ? 'text' : 'tonal'"
              :title="framed ? t('layout.switchTo') : undefined"
              :aria-label="t('layout.switchTopologyGroup')"
              :class="framed ? 'tw:font-medium' : 'tw:w-full'"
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
        <!-- The framed layout always has a drawer header, in line with the
             pane headers; with one component it names that component -->
        <div
          v-else-if="framed && currentItemTitle"
          class="weboc-drawer-header weboc-drawer-title tw:gap-(--ui-control-gap) tw:px-(--ui-control-px) tw:font-medium"
        >
          <UiIcon
            :name="activeComponent?.icon ?? toCharacterIcon(currentItemTitle)"
          />
          <span v-if="!rail" class="tw:truncate">{{ currentItemTitle }}</span>
        </div>
        <div
          id="web-oc-toolbar-target"
          class="tw:flex tw:p-2 tw:bg-(--ui-surface-light)"
        />
      </template>
      <template #append="{ rail }">
        <!-- At the end of a rail that opens, where it moves no icons -->
        <div
          v-if="isLow && !isInstalledPWA && shownNavigation === 'rail' && !rail"
          class="weboc-app-bar weboc-drawer-brand"
          :style="appBarStyle"
        >
          <AppBarBrand :to="{ name: 'Default' }" />
        </div>
        <div
          class="weboc-drawer-footer tw:flex tw:items-center tw:justify-between tw:p-2"
        >
          <div
            class="tw:flex tw:items-center tw:gap-1"
            :class="rail && 'tw:flex-col'"
          >
            <UiMenu>
              <UiMenuTrigger icon :aria-label="t('layout.help')">
                <UiIcon name="mdi-help-circle-outline" />
                <ShortcutBadge
                  v-if="!showShortcutsButton"
                  shortcut="global.showShortcuts"
                />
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
                <UiMenuItem
                  :aria-keyshortcuts="shortcutsOverviewAria"
                  @select="showShortcutsOverview = true"
                  >{{ t('shortcuts.title')
                  }}<kbd aria-hidden="true" class="tw:ms-auto">{{
                    shortcutsOverviewText
                  }}</kbd></UiMenuItem
                >
                <UiMenuItem @select="$router.push({ name: 'About' })">{{
                  t('layout.about')
                }}</UiMenuItem>
              </UiMenuContent>
            </UiMenu>
            <span v-if="showShortcutsButton" class="tw:inline-flex">
              <UiIconButton
                icon="mdi-keyboard-outline"
                :label="t('shortcuts.title')"
                :title="`${t('shortcuts.title')} (${shortcutsOverviewText})`"
                :aria-keyshortcuts="shortcutsOverviewAria"
                data-test-id="keyboard-shortcuts-button"
                @click="showShortcutsOverview = true"
              />
              <ShortcutBadge shortcut="global.showShortcuts" />
            </span>
          </div>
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
    <UiMain id="main" class="tw:outline-none">
      <!-- The tabs and the navigation show it on the screen -->
      <h1 v-if="pageName" class="tw:sr-only!">{{ pageName }}</h1>
      <!-- Full width below 1024px: next to the 320px main drawer a side panel
           would leave too little room for the view -->
      <UiSplitView
        ref="mainSplit"
        v-model:size="sidePanelWidth"
        :default-size="sidePanelDefaultWidth"
        :preferred-main="isLaptop ? TIME_SERIES_SPLIT_WIDTH : undefined"
        :open="sidePanel !== null"
        :expanded="mdAndDown"
        :label="t('sidePanel.resize')"
      >
        <Suspense>
          <router-view />
        </Suspense>
        <template #side>
          <div class="tw:h-full" id="main-side-panel" />
        </template>
      </UiSplitView>
      <StartupDialog />
      <SearchDialog v-model="showSearchDialog" />
      <KeyboardShortcutsDialog v-model="showShortcutsOverview" />
      <ShortcutHintsStatus />
    </UiMain>
    <div v-if="framed && lgAndUp" ref="sidePanelRail" class="side-panel-rail" />
  </UiLayout>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiLayout from '@/components/ui/layout/UiLayout.vue'
import UiMain from '@/components/ui/layout/UiMain.vue'
import UiSplitView from '@/components/ui/layout/UiSplitView.vue'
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
  onUnmounted,
  ref,
  useTemplateRef,
  provide,
  shallowRef,
  watch,
} from 'vue'
import AppBarMenu from './AppBarMenu.vue'
import ConnectionMark from '@/components/connection/ConnectionMark.vue'
import { appBarMenuItemsKey, type AppBarMenuItem } from './appBarMenu'
import { navigationMode } from './navigationMode'
import {
  isLaptopWidth,
  LAPTOP_SIDE_PANEL_WIDTH,
  useMainNavigation,
} from './useMainNavigation'
import { TIME_SERIES_SPLIT_WIDTH } from '@/components/timeseries/splitWidth'
import NavigationDrawer from './NavigationDrawer.vue'
import SkipLink from './SkipLink.vue'
import { usePageName } from '@/services/usePageName'
import { useBreakpoints } from '@/services/useBreakpoints'
import { StorageSerializers, unrefElement, useStorage } from '@vueuse/core'
import {
  openSidePanelKey,
  type OpenSidePanelSpace,
} from '@/components/sidepanel/openSidePanel'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '../stores/config.ts'
import { useRoute } from 'vue-router'
import LoginComponent from '../views/auth/LoginComponent.vue'
import UserSettingsMenu from '../components/user-settings/UserSettingsMenu.vue'
import TimeControlMenu from '../components/time-control/TimeControlMenu.vue'
import StartupDialog from '@/components/dialog/StartupDialog.vue'
import SearchDialog from '@/components/dialog/SearchDialog.vue'
import KeyboardShortcutsDialog from '@/components/dialog/KeyboardShortcutsDialog.vue'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import ShortcutHintsStatus from '@/components/shortcuts/ShortcutHintsStatus.vue'
import AppBarBrand from '@/components/branding/AppBarBrand.vue'
import { useAppBarStyle } from '@/components/branding/useAppBarStyle'

import { configManager } from '@/services/application-config'
import { version } from '@/../package.json'
import { toCharacterIcon } from '@/lib/icons/index.ts'
import { useUserSettingsStore } from '@/stores/userSettings.ts'
import { useCustomStyleSheet } from '@/services/useCustomStyleSheet/index.ts'
import { useSharedRequestHistoryTracker } from '@/services/useSharedRequestHistory'
import {
  useDefinedShortcut,
  useDefinedShortcutHint,
} from '@/services/useShortcut'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'

const configStore = useConfigStore()
const settings = useUserSettingsStore()
const configuratorMode = useConfiguratorModeStore()
const { t } = useI18n()
const { name: pageName } = usePageName()

const {
  width,
  xs,
  mobile,
  isLow,
  lgAndUp,
  mdAndDown,
  canHover,
  coarsePointer,
} = useBreakpoints()
/** Without the logo and the search field, which is an icon then */
const hasSmallBar = computed(() => mobile.value || isLow.value)

const navigation = computed(() =>
  navigationMode(width.value, {
    canHover: canHover.value,
    minimal: settings.get('ui.sidebar-style')?.value === 'minimal',
  }),
)
const sidePanel = shallowRef<OpenSidePanelSpace | null>(null)
provide(openSidePanelKey, sidePanel)
const {
  mode: shownNavigation,
  open: drawer,
  expanded: navigationExpanded,
  toggle: toggleNavigation,
} = useMainNavigation({
  mode: navigation,
  width,
  sidePanelOpen: () => sidePanel.value !== null,
  canHover,
})

// Before the navigation next to the content closes with the focus in it, move
// the focus to the button that opens it again. Over the page, the modal drawer
// takes care of its own focus.
const navigationToggle = useTemplateRef('navigationToggle')
watch(drawer, (isOpen) => {
  if (isOpen || shownNavigation.value === 'hidden') return
  if (document.activeElement?.closest('[data-name="ui-navigation-drawer"]'))
    unrefElement(navigationToggle)?.focus()
})

function openHelp(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
const showSearchDialog = ref(false)
const showTimeControl = ref(false)
const showSettings = ref(false)

const appBarMenuItems = shallowRef<AppBarMenuItem[]>([])
provide(appBarMenuItemsKey, appBarMenuItems)

const route = useRoute()
watch(
  () => route.fullPath,
  () => {
    if (navigation.value === 'hidden') drawer.value = false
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
provide('sidePanelRail', useTemplateRef('sidePanelRail'))

const isLaptop = computed(() => isLaptopWidth(width.value))
const sidePanelDefaultWidth = computed(() => {
  const defaultWidth = sidePanel.value?.defaultWidth ?? 450
  return isLaptop.value
    ? Math.min(defaultWidth, LAPTOP_SIDE_PANEL_WIDTH)
    : defaultWidth
})
// The navigation and the panel change together. Measure in the same frame, so
// that the map and the charts get their new size at once.
const mainSplit = useTemplateRef('mainSplit')
watch([sidePanel, shownNavigation], () => mainSplit.value?.measure(), {
  flush: 'post',
})
// One width for all side panels, so switching between them moves nothing
const sidePanelWidth = useStorage<number | null>(
  'weboc-side-panel-width-v1.0.0',
  null,
  globalThis.localStorage,
  { serializer: StorageSerializers.number, writeDefaults: false },
)
const appBar = useTemplateRef('appBar')
// The app bar colour of the custom style sheet or the branding
const { style: appBarStyle, update: updateAppBarStyles } =
  useAppBarStyle(appBar)

// The search dialog is modal, which pauses page shortcuts, so it registers
// its own Mod+K to close itself again.
useDefinedShortcut('global.search', () => (showSearchDialog.value = true))
const { text: searchShortcutText, ariaKeyshortcuts: searchShortcutAria } =
  useDefinedShortcutHint('global.search')

const showShortcutsOverview = ref(false)
useDefinedShortcut(
  'global.showShortcuts',
  () => (showShortcutsOverview.value = true),
)
const { text: shortcutsOverviewText, ariaKeyshortcuts: shortcutsOverviewAria } =
  useDefinedShortcutHint('global.showShortcuts')

// Only with a keyboard and a mouse, and unless the user turned it off
const showShortcutsButton = computed(
  () =>
    canHover.value &&
    !coarsePointer.value &&
    settings.get('ui.showShortcutsButton')?.value !== false,
)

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

// The framed layout (layout-framed.css). Phones keep the classic layout:
// the drawer is modal there and the frame would only cost room.
const framed = computed(
  () => settings.get('ui.layout')?.value === 'framed' && !mobile.value,
)
const layout = computed(() => (framed.value ? 'framed' : 'classic'))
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

/* Buttons on the bar follow the text colour of the bar, which contrasts with
   any configured background, and all have the corners of the ui.shape setting */
.weboc-app-bar {
  --ui-hover: color-mix(in srgb, currentColor 9%, transparent);
  --ui-active: color-mix(in srgb, currentColor 20%, transparent);
  --ui-ring: currentColor;
  --ui-ring-offset: -2px;
  --ui-radius-icon-button: var(--ui-radius-control);
}

/* The title gives more way than the period next to the time */
.app-bar-node-controls {
  display: flex;
  flex-shrink: 3;
  align-items: center;
  gap: var(--ui-control-gap);
  min-width: 0;
}

/* The search field gives way to a long period next to the time, before the
   logo and the views do. Its text goes when there is no room for it. */
.weboc-app-bar .app-bar-search {
  container-type: inline-size;
  flex: 0 1000000 auto;
  width: 6.5rem;
  min-width: var(--ui-control-height);
  overflow: hidden;
}

.weboc-app-bar .app-bar-search > span {
  min-width: 0;
}

.weboc-app-bar .app-bar-search > span > span {
  overflow: hidden;
  text-overflow: ellipsis;
}

@container (width < 9rem) {
  .weboc-app-bar .app-bar-search kbd {
    display: none;
  }
}

@container (width < 3rem) {
  .weboc-app-bar .app-bar-search > span > span {
    display: none;
  }
}

.app-bar-title {
  min-width: 0;
  padding-inline: 0.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

#app-bar-content-center:has(*) ~ .app-bar-title {
  display: none;
}

/* The rails at both sides, of the navigation and of the side panels, are
   equally wide: a button and a gap at the edge of the window */
.weboc-layout {
  --ui-rail-inset: 4px;
  --ui-rail-button-size: max(36px, var(--ui-control-height));
  --ui-rail-width: calc(var(--ui-rail-button-size) + var(--ui-rail-inset));
  --ui-rail-icon-center: calc(
    var(--ui-rail-inset) + var(--ui-rail-button-size) / 2
  );
}

/* Line up the icons in the navigation rail. Also while it is expanded, so
   they stay in place. */
[data-rail] .weboc-drawer-link {
  padding-inline-start: calc(var(--ui-rail-icon-center) - 0.75em);
}

[data-rail] .weboc-drawer-title {
  padding-inline-start: calc(
    var(--ui-rail-icon-center) - var(--ui-icon-size) / 2
  );
}

[data-rail] .weboc-drawer-switch {
  padding-inline-start: var(--ui-rail-inset);
}

[data-rail] .weboc-drawer-switch button {
  justify-content: flex-start;
  padding-inline-start: calc(
    (var(--ui-rail-button-size) - var(--ui-icon-size)) / 2
  );
}

[data-rail] .weboc-drawer-footer {
  padding-inline-start: calc(
    var(--ui-rail-icon-center) - var(--ui-control-height) / 2
  );
}

[data-rail]:not([data-expanded])
  :is(.weboc-drawer-switch, .weboc-drawer-footer) {
  padding-inline-end: 0;
}

[data-rail]:not([data-expanded]) .weboc-drawer-switch button {
  width: var(--ui-rail-button-size);
  padding-inline-end: 0;
}

.weboc-drawer-brand {
  display: flex;
  align-items: center;
  min-height: var(--ui-toolbar-height);
  padding-inline: 1rem;
}

/* In a low window all bars are as high as a button for a finger, or less */
.weboc-layout[data-low][data-layout]
  :is(.weboc-app-bar, .weboc-drawer-brand, .weboc-drawer-header) {
  min-height: min(var(--ui-toolbar-height), 2.75rem);
}

/* Also when a style sheet of the organisation makes it higher, which is for
   the logo that is not in it now */
.weboc-layout[data-low][data-layout] .weboc-app-bar:not(.weboc-drawer-brand) {
  height: auto;
}

/* Below Tailwind's sm breakpoint, as the xs of useBreakpoints. The title gets
   the room that the buttons leave; the bar is always one row. */
@media (width < 40rem) {
  .weboc-app-bar {
    column-gap: 0;
  }

  .app-bar-node-controls {
    flex: 1 1 0;
  }
}

html,
body {
  margin: 0px;
  overflow-y: auto;
  height: 100%;
}

#app,
.weboc-layout {
  height: 100%;
  overflow: hidden;
}

#web-oc-toolbar-target:empty {
  display: none;
}
</style>
