<template>
  <!-- On small screens the other panels are in the menu of the app bar, so
       there is at most one button -->
  <div v-if="!rail && mobile" class="tw:flex tw:items-center">
    <component
      v-for="panel in persistentSidePanels"
      :key="panel.type"
      :is="panel.button"
      :active="rootPanelType === panel.type"
      @click="togglePersistentPanel(panel.type, $event)"
    />
  </div>
  <UiToolbarItems
    v-else-if="!rail"
    :label="t('sidePanel.panels')"
    class="tw:gap-0!"
  >
    <UiToolbarButtonBase
      v-for="panel in persistentSidePanels"
      :key="panel.type"
    >
      <template #render="{ props: itemProps }">
        <component
          :is="panel.button"
          v-bind="itemProps"
          :active="rootPanelType === panel.type"
          @click="togglePersistentPanel(panel.type, $event)"
        />
      </template>
    </UiToolbarButtonBase>
    <UiToolbarButtonBase v-if="menuSidePanel !== null">
      <template #render="{ props: itemProps }">
        <UiIconButton
          v-bind="itemProps"
          :icon="menuSidePanel.railIcon ?? menuSidePanel.icon"
          :label="getTitleForSidePanel(menuSidePanel.type)"
          :active="rootPanelType === menuSidePanel.type"
          :aria-description="statusOf(menuSidePanel.type)?.description"
          @click="toggleSidePanel(menuSidePanel.type)"
        >
          <SidePanelStatusMarks :status="statusOf(menuSidePanel.type)" />
        </UiIconButton>
      </template>
    </UiToolbarButtonBase>
    <UiMenu v-if="menuSidePanels.length > 1">
      <UiToolbarButtonBase>
        <template #render="{ props: itemProps }">
          <SidePanelMoreTrigger
            v-bind="itemProps"
            :label="t('sidePanel.more')"
            :status="hiddenStatus"
          />
        </template>
      </UiToolbarButtonBase>
      <UiMenuContent align="end">
        <UiMenuItem
          v-for="sidePanel in menuSidePanels"
          :key="sidePanel.type"
          :aria-current="rootPanelType === sidePanel.type"
          class="tw:aria-current:text-(--ui-brand)"
          :aria-description="statusOf(sidePanel.type)?.description"
          @select="openSidePanel(sidePanel.type)"
          ><UiIcon :name="sidePanel.railIcon ?? sidePanel.icon" />{{
            getTitleForSidePanel(sidePanel.type)
          }}<SidePanelStatusMarks :status="statusOf(sidePanel.type)" inline
        /></UiMenuItem>
      </UiMenuContent>
    </UiMenu>
  </UiToolbarItems>

  <Teleport v-if="rail" :to="rail">
    <!-- Outside the app bar and the content, so a landmark of its own -->
    <section :aria-label="t('sidePanel.panels')">
      <UiToolbarItems
        :label="t('sidePanel.panels')"
        orientation="vertical"
        class="side-panel-rail__items"
      >
        <UiToolbarButtonBase
          v-for="panel in persistentSidePanels"
          :key="panel.type"
        >
          <template #render="{ props: itemProps }">
            <component
              :is="panel.button"
              v-bind="itemProps"
              rail
              aria-controls="main-side-panel"
              :aria-expanded="rootPanelType === panel.type"
              :active="rootPanelType === panel.type"
              @click="togglePersistentPanel(panel.type, $event)"
            />
          </template>
        </UiToolbarButtonBase>
        <UiToolbarButtonBase v-for="panel in menuSidePanels" :key="panel.type">
          <template #render="{ props: itemProps }">
            <UiIconButton
              v-bind="itemProps"
              :icon="panel.railIcon ?? panel.icon"
              :label="getTitleForSidePanel(panel.type)"
              aria-controls="main-side-panel"
              :aria-expanded="rootPanelType === panel.type"
              :active="rootPanelType === panel.type"
              :aria-description="statusOf(panel.type)?.description"
              @click="toggleSidePanel(panel.type)"
            >
              <SidePanelStatusMarks :status="statusOf(panel.type)" />
            </UiIconButton>
          </template>
        </UiToolbarButtonBase>
      </UiToolbarItems>
    </section>
  </Teleport>

  <SidePanelContent
    ref="content"
    v-if="activePanel !== null"
    :title="getTitleForSidePanel(activePanel.type)"
    :width="findSidePanel(activePanel.type)?.width"
    :has-rail="!!rail"
    :can-go-back="canGoBack"
    :pinned="isPinned"
    class="tw:h-full"
    @update:pinned="storedPinned = $event"
    @back="popPanel()"
    @close="closePanels()"
    @escape="onEscape"
  >
    <div
      v-for="(panel, index) in panelStack"
      v-show="index === panelStack.length - 1"
      :key="`${index}-${panel.type}`"
      class="tw:flex tw:flex-col tw:flex-1 tw:overflow-hidden"
    >
      <component
        :is="getComponentForSidePanel(panel.type)"
        :topology-node="topologyNode"
        v-bind="propsForSidePanel(panel)"
        @open-side-panel="pushRequestedPanel"
        @navigate="emit('navigate', $event)"
      />
    </div>
  </SidePanelContent>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type {
  SidePanelSettings,
  TopologyNode,
} from '@deltares/fews-pi-requests'
import { useStorage } from '@vueuse/core'
import {
  type Component,
  type Ref,
  inject,
  computed,
  onUnmounted,
  nextTick,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { useI18n } from 'vue-i18n'
import {
  isNavigationFailure,
  NavigationFailureType,
  useRoute,
  useRouter,
} from 'vue-router'

import type { NavigateRoute } from '@/lib/router'
import {
  getEnabledSidePanels,
  getSidePanelTypeForShowComponent,
  type SidePanel,
  type SidePanelType,
} from '@/lib/sidepanel'

import { useConfigStore } from '@/stores/config'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'
import { appBarMenuItemsKey } from '@/layouts/appBarMenu'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useConfiguredSidePanel } from '@/services/useConfiguredSidePanel'
import { useLogDisplay } from '@/services/useLogDisplay'
import { provideSidePanelControl } from '@/services/useSidePanelControl'
import {
  useSidePanelStack,
  type OpenSidePanel,
} from '@/services/useSidePanelStack'

import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import { UiToolbarButtonBase, UiToolbarItems } from '@/components/ui/toolbar'
import SidePanelMoreTrigger from '@/components/sidepanel/SidePanelMoreTrigger.vue'
import SidePanelStatusMarks from '@/components/sidepanel/SidePanelStatusMarks.vue'
import { useSidePanelStatus } from '@/services/useSidePanelStatus'
import SidePanelContent from '@/components/sidepanel/SidePanelContent.vue'

interface Props {
  topologyNode?: TopologyNode
  locationIds?: string
  showActiveThresholdCrossingsForFilters?: boolean
  /** Panel configured in the component settings of the topology node. */
  showComponent?: SidePanelSettings['showComponent']
  /** Whether the component settings of the topology node have been loaded. */
  componentSettingsReady?: boolean
  /** Panel requested by the route when the topology display was opened. */
  initialSidePanel?: string
}
const props = defineProps<Props>()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const rail = inject<Readonly<Ref<HTMLElement | null>>>('sidePanelRail')
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const configStore = useConfigStore()
const configuratorMode = useConfiguratorModeStore()

const enabledSidePanels = computed<SidePanel[]>(() =>
  getEnabledSidePanels(configStore.general.sidePanel, {
    thresholds: props.showActiveThresholdCrossingsForFilters ?? false,
    sharedRequests: configuratorMode.isEnabled,
  }),
)
// Persistent panels have their own permanent button in the toolbar, the other
// panels share a single button with a menu to select the panel to show.
const persistentSidePanels = computed<SidePanel[]>(() =>
  enabledSidePanels.value.filter((sidePanel) => sidePanel.persistent),
)
const menuSidePanels = computed<SidePanel[]>(() =>
  enabledSidePanels.value.filter((sidePanel) => !sidePanel.persistent),
)

const { mobile } = useBreakpoints()

const {
  stack: panelStack,
  activePanel,
  rootPanelType,
  canGoBack,
  open: openPanel,
  pushRequest: pushRequestedPanel,
  pop: popPanel,
  close: closePanels,
} = useSidePanelStack(() =>
  enabledSidePanels.value.map((sidePanel) => sidePanel.type),
)

// Only one of the non-persistent panels is shown in the toolbar at a time.
const menuSidePanelType = ref<SidePanelType | null>(
  menuSidePanels.value[0]?.type ?? null,
)
const menuSidePanel = computed<SidePanel | null>(
  () => findSidePanel(menuSidePanelType.value) ?? null,
)
// Fall back to the first panel when the selected panel is no longer enabled.
watch(menuSidePanels, (sidePanels) => {
  if (
    sidePanels.some((sidePanel) => sidePanel.type === menuSidePanelType.value)
  )
    return
  menuSidePanelType.value = sidePanels[0]?.type ?? null
})

const statusOf = useSidePanelStatus(() =>
  menuSidePanels.value.map((sidePanel) => sidePanel.type),
)
// Without a rail only one panel has a button, the menu has the others
const hiddenStatus = computed(() => {
  const statuses = menuSidePanels.value
    .filter((sidePanel) => sidePanel.type !== menuSidePanel.value?.type)
    .flatMap((sidePanel) => statusOf(sidePanel.type) ?? [])
  if (!statuses.length) return
  // Failures go before picked runs, which are not added to them
  const counted = statuses.filter((status) => status.count > 0)
  const failures = counted.filter((status) => !status.color)
  const shown = failures.length > 0 ? failures : counted
  return {
    count: shown.reduce((total, status) => total + status.count, 0),
    color: shown[0]?.color,
    quiet: shown.every((status) => status.quiet),
    unavailable: statuses.some((status) => status.unavailable),
    description:
      statuses.flatMap((status) => status.description ?? []).join('. ') ||
      undefined,
  }
})

const logDisplayId = computed(
  () => configStore.general.sidePanel?.logDisplay?.logDisplayId,
)
const { logDisplay } = useLogDisplay(logDisplayId)

function findSidePanel(type: SidePanelType | null): SidePanel | undefined {
  if (type === null) return undefined
  return enabledSidePanels.value.find((sidePanel) => sidePanel.type === type)
}

function getComponentForSidePanel(type: SidePanelType): Component | undefined {
  return findSidePanel(type)?.component
}

function getTitleForSidePanel(type: SidePanelType): string {
  const importStatusEnabled =
    configStore.general.sidePanel?.importStatus?.enabled ?? false
  const exportStatusEnabled =
    configStore.general.sidePanel?.exportStatus?.enabled ?? false

  if (type === 'importStatus' && importStatusEnabled && exportStatusEnabled) {
    return t('sidePanel.importExportStatus')
  }

  if (type === 'exportStatus' && !importStatusEnabled && exportStatusEnabled) {
    return t('sidePanel.exportStatus')
  }

  const title = t(`sidePanel.${type}`)

  if (type === 'logDisplay') {
    return logDisplay.value?.name ?? title
  }

  return title
}

function propsForSidePanel(panel: OpenSidePanel): Record<string, unknown> {
  const importStatusEnabled =
    configStore.general.sidePanel?.importStatus?.enabled ?? false
  const exportStatusEnabled =
    configStore.general.sidePanel?.exportStatus?.enabled ?? false

  switch (panel.type) {
    case 'logDisplay':
      return { logDisplayId: logDisplayId.value, ...panel.props }
    case 'thresholds':
      return { locationIds: props.locationIds, ...panel.props }
    case 'importStatus':
    case 'exportStatus': {
      const baseProps = {
        showImport: importStatusEnabled,
        showExport: exportStatusEnabled,
      }

      return panel.props ? { ...baseProps, ...panel.props } : baseProps
    }
    default:
      return panel.props
  }
}

function openSidePanel(type: SidePanelType): void {
  if (!findSidePanel(type)?.persistent) menuSidePanelType.value = type
  openPanel(type)
}

// Displays can open a panel, e.g. the task overview from a time series window
provideSidePanelControl(
  () => enabledSidePanels.value.map((sidePanel) => sidePanel.type),
  openSidePanel,
  pushRequestedPanel,
)

function toggleSidePanel(type: SidePanelType): void {
  if (rootPanelType.value === type) {
    closePanels()
  } else {
    openSidePanel(type)
  }
}

// The thresholds panel opened with the keyboard: the focus goes into it, and
// Escape closes it and gives the focus back. Other panels, such as the one to
// run tasks with its input, are left alone.
const content = useTemplateRef('content')
let opener: HTMLElement | undefined

async function togglePersistentPanel(type: SidePanelType, event?: MouseEvent) {
  toggleSidePanel(type)
  const target = event?.currentTarget
  // A click of the keyboard has no pointer presses to count
  const byKeyboard = event?.detail === 0 && target instanceof HTMLElement
  opener =
    type === 'thresholds' && rootPanelType.value === type && byKeyboard
      ? target
      : undefined
  if (!opener) return
  await nextTick()
  await content.value?.focus()
}

watch(
  () => activePanel.value?.type,
  (type) => {
    if (type !== 'thresholds') opener = undefined
  },
)

function onEscape() {
  if (!opener) return
  const target = opener
  opener = undefined
  closePanels()
  target.focus()
}

// Small screens have no room for a button next to the menu of the app bar.
const appBarMenuItems = inject(appBarMenuItemsKey, undefined)
watchEffect(() => {
  if (!appBarMenuItems) return
  appBarMenuItems.value = menuSidePanels.value.map((sidePanel) => ({
    id: sidePanel.type,
    title: getTitleForSidePanel(sidePanel.type),
    icon: sidePanel.railIcon ?? sidePanel.icon,
    active: rootPanelType.value === sidePanel.type,
    status: statusOf(sidePanel.type),
    select: () => openSidePanel(sidePanel.type),
  }))
})
onUnmounted(() => {
  if (appBarMenuItems) appBarMenuItems.value = []
})

const storedPinned = useStorage(
  'weboc-side-panel-pinned-v1.0.0',
  false,
  globalThis.localStorage,
  { mergeDefaults: true, writeDefaults: false },
)
// The pin button is part of the side panel, so without an open panel the pin
// could not be released.
const isPinned = computed(
  () => storedPinned.value && rootPanelType.value !== null,
)
watch(rootPanelType, (type) => {
  if (type === null) storedPinned.value = false
})

const routeSidePanel = enabledSidePanels.value.find(
  (sidePanel) => sidePanel.type === props.initialSidePanel,
)
if (routeSidePanel) openSidePanel(routeSidePanel.type)

useConfiguredSidePanel({
  nodeId: () => props.topologyNode?.id,
  isReady: () => props.componentSettingsReady ?? false,
  configuredPanelType: () =>
    getSidePanelTypeForShowComponent(
      props.showComponent,
      enabledSidePanels.value.map((sidePanel) => sidePanel.type),
    ),
  isPinned,
  rootPanelType,
  open: openSidePanel,
  close: closePanels,
})

// The route of the topology display, which contains the side panel.
const topologyRouteRecord = route.matched[0]

function syncSidePanelToRoute(): void {
  const current = router.currentRoute.value
  if (!current.matched.includes(topologyRouteRecord)) return

  const type = rootPanelType.value
  if ((current.query.sidePanel ?? null) === type) return

  router.replace({
    query: { ...current.query, sidePanel: type ?? undefined },
    hash: current.hash,
  })
}

watch(rootPanelType, syncSidePanelToRoute, { immediate: true })

// The open panel is leading: navigating within the application does not always
// preserve the query parameter, and an update of the route can be cancelled by
// a concurrent navigation, so it is restored after each completed navigation.
const removeAfterEach = router.afterEach((_to, _from, failure) => {
  if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
  syncSidePanelToRoute()
})
onUnmounted(removeAfterEach)
</script>
