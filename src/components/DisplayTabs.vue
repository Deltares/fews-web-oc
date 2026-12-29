<template>
  <div v-if="layout === 'menu'" class="display-tabs-title">
    <UiMenu v-if="visibleDisplayTabs.length > 1">
      <UiMenuTrigger class="display-tabs-title__button">
        <span class="display-tabs-title__text">
          <span class="display-tabs-title__name">{{ title }}</span>
          <span class="display-tabs-title__view">{{ activeTab?.title }}</span>
        </span>
        <span class="tw:sr-only">, {{ t('layout.changeView') }}</span>
        <UiIcon name="mdi-chevron-down" size="sm" class="tw:shrink-0" />
      </UiMenuTrigger>
      <UiMenuContent>
        <MenuItem
          v-for="tab in visibleDisplayTabs"
          :key="tab.id"
          :aria-current="tab === activeTab ? 'page' : undefined"
          :class="menuItemClasses"
          class="tw:text-inherit tw:no-underline tw:aria-[current=page]:font-medium tw:aria-[current=page]:text-(--ui-active-text)"
        >
          <template #render="{ props: itemProps }">
            <RouterLink v-bind="itemProps" :to="tab.to" :target="tab.target">
              <UiIcon :name="tab.icon" />{{ tab.title }}
              <UiIcon
                v-if="tab === activeTab"
                name="mdi-check"
                size="sm"
                class="tw:ms-auto"
              />
            </RouterLink>
          </template>
        </MenuItem>
      </UiMenuContent>
    </UiMenu>
    <span v-else class="display-tabs-title__text tw:px-2">
      <span class="display-tabs-title__name">{{ title }}</span>
      <span v-if="activeTab" class="display-tabs-title__view">{{
        activeTab.title
      }}</span>
    </span>
  </div>
  <nav
    v-else-if="visibleDisplayTabs.length > 1"
    class="tw:flex tw:items-center tw:gap-0.5"
    :aria-label="t('layout.views')"
  >
    <RouterLink
      v-for="tab in visibleDisplayTabs"
      :key="tab.id"
      :to="tab.to"
      :target="tab.target"
      :class="buttonClasses('text', { icon: layout === 'icons' })"
      class="tw:no-underline"
      :data-active="tab === activeTab ? '' : undefined"
      :aria-current="tab === activeTab ? 'page' : undefined"
      :aria-label="layout === 'icons' ? tab.title : undefined"
      :title="layout === 'icons' ? tab.title : undefined"
      ><UiIcon :name="tab.icon" /><template v-if="layout === 'labels'">{{
        tab.title
      }}</template></RouterLink
    >
  </nav>
</template>

<script setup lang="ts">
import { MenuItem } from '@ui-sdk/vue/menu'
import { menuItemClasses } from '@/components/ui/menu/classes'
import { buttonClasses } from '@/components/ui/button/variants'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiMenu, UiMenuContent, UiMenuTrigger } from '@/components/ui/menu'
import { componentTypeToRouteNameMap } from '@/lib/topology/component'
import { displayTabsLayout } from '@/lib/topology/displayTabsLayout'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useTimeControlLength } from '@/services/useSelectedPeriodLabel'
import { useViewName } from '@/services/useViewName'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import {
  displayTabsForNode,
  type DisplayTab,
} from '@/lib/topology/displayTabs.js'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useMicroFrontEnd } from '@/composables/useMicroFrontEnd'
import { computed, ref, watchEffect } from 'vue'
import type { WebOCComponentSettingsClass } from '@deltares/fews-pi-requests'
import { filterDisplayTabs } from '@/lib/topology/filterDisplayTabs'

interface Props {
  nodeId?: string | string[]
  settings?: WebOCComponentSettingsClass
  /** The name of the node, shown with the view where the views don't fit */
  title?: string
}

const props = defineProps<Props>()

const displayTabs = ref<DisplayTab[]>([])
const visibleDisplayTabs = computed(() =>
  filterDisplayTabs(displayTabs.value, props.settings).map((tab) => ({
    ...tab,
    title: viewName(tab.type),
  })),
)
const { t } = useI18n()
const viewName = useViewName()
const route = useRoute()
const { width, xs, lgAndUp } = useBreakpoints()

// The routes with a location are children of the route of the view
const activeTab = computed(() =>
  visibleDisplayTabs.value.find((tab) =>
    route.matched.some(
      ({ name }) => name === componentTypeToRouteNameMap[tab.type],
    ),
  ),
)
const userSettings = useUserSettingsStore()
const timeCharacters = useTimeControlLength()
const layout = computed(() =>
  displayTabsLayout(
    visibleDisplayTabs.value.map((tab) => tab.title),
    width.value,
    {
      phone: xs.value,
      desktop: lgAndUp.value,
      framed: userSettings.get('ui.layout')?.value === 'framed',
      timeCharacters: timeCharacters.value,
    },
  ),
)
const topologyNodesStore = useTopologyNodesStore()
const { microFrontEndConfig } = useMicroFrontEnd()

// Update the displayTabs if the active node changes (or if the topologyMap changes).
// Redirect to the corresponding display of the updated active tab.
watchEffect(async () => {
  // Check if the current displayTab already matches the active node.
  if (!props.nodeId) return
  const nodeId = props.nodeId
  const activeNodeId = Array.isArray(nodeId) ? nodeId.at(-1) : nodeId
  if (activeNodeId === undefined) return

  const parentNodeIdNodeId =
    Array.isArray(props.nodeId) && props.nodeId.length > 1
      ? props.nodeId[0]
      : undefined

  // Check if the active node is a leaf.
  const node = topologyNodesStore.getNodeById(activeNodeId)
  if (node === undefined) {
    return
  }

  // Create the displayTabs for the active node.
  const microFrontEndId = node.microFrontEnds?.[0]?.id
  const microFrontEndIcon = microFrontEndConfig().find(
    (microFrontEnd) => microFrontEnd.id === microFrontEndId,
  )?.icon
  const tabs = await displayTabsForNode(node, parentNodeIdNodeId)
  displayTabs.value = tabs.map((tab) =>
    tab.type === 'micro-frontend-display'
      ? { ...tab, icon: microFrontEndIcon || tab.icon }
      : tab,
  )
})
</script>

<style scoped>
.display-tabs-title {
  display: flex;
  min-width: 0;
}

/* The title gives way to the other controls in the bar */
.display-tabs-title__button {
  flex: 0 1 auto;
  min-width: 0;
  padding-inline: 0.5rem;
  gap: 0.25rem;
}

.display-tabs-title__text {
  display: grid;
  min-width: 0;
  text-align: start;
  line-height: 1.2;
}

.display-tabs-title__name,
.display-tabs-title__view {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.display-tabs-title__name {
  font-size: var(--ui-font-size);
  font-weight: 600;
}

.display-tabs-title__view {
  font-size: 0.8125rem;
  font-weight: 400;
}
</style>
