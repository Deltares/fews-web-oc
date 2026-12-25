<template>
  <template v-for="(element, index) in group.elements" :key="index">
    <UiCard
      :ref="(card) => setCard(index, card)"
      :style="
        isEnlarged(index) ? undefined : { gridArea: element.gridTemplateArea }
      "
      class="dashboard-panel tw:flex tw:flex-col"
      :class="{
        'dashboard-panel--enlarged': isEnlarged(index),
        'dashboard-panel--hidden': isHidden(index),
      }"
      :inert="isHidden(index)"
      variant="outlined"
    >
      <DashboardItem
        v-if="element.items"
        :item="getDashboardItem(element.items)"
        :siblings="element.items"
        :panel-id="panelId(index)"
        :actionEventBus="actionEventBus"
        :settings="settings"
        @dashboardAction="onDashboardAction"
        @navigate="emit('navigate', $event)"
      />
    </UiCard>
    <!-- Keeps the place of the enlarged panel in the grid -->
    <div
      v-if="isEnlarged(index)"
      :style="{ gridArea: element.gridTemplateArea, ...placeholderSize }"
    />
  </template>
</template>

<script setup lang="ts">
import UiCard from '@/components/ui/card/UiCard.vue'
import DashboardItem from '@/components/dashboard/DashboardItem.vue'
import type {
  WebOCDashboardItem,
  WebOCDashboardGroup,
} from '@deltares/fews-pi-requests'
import {
  type ComponentPublicInstance,
  type CSSProperties,
  ref,
  watch,
} from 'vue'
import type { SsdActionResult } from '@deltares/fews-ssd-requests'
import type { DashboardActionEventBus } from '@/lib/topology/dashboardActions'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { provideMapSync } from '@/services/useMapSync'
import { provideSelectedElevation } from '@/services/useSelectedElevation'
import { useDashboardPanels } from '@/services/useDashboardPanel'
import type { NavigateRoute } from '@/lib/router'

interface Props {
  group: WebOCDashboardGroup
  /** The position of the group in the dashboard, for the ids of its panels */
  groupIndex?: number
  settings?: ComponentSettings
}

const props = withDefaults(defineProps<Props>(), { groupIndex: 0 })

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

// Provide group level shared state
provideMapSync()
provideSelectedElevation()

const panels = useDashboardPanels()
const panelId = (index: number) => `${props.groupIndex}-${index}`
const isEnlarged = (index: number) =>
  panels?.enlargedPanelId.value === panelId(index)
// A hidden panel keeps its place and size: charts and maps do not lay out
// again for a width of 0, and are as they were when the panels come back
const isHidden = (index: number) =>
  panels?.enlargedPanelId.value !== undefined && !isEnlarged(index)

// The enlarged panel leaves the grid. A placeholder of the size the panel had
// keeps the rows and columns, and so the other panels, as they were.
const cards = new Map<number, Element>()
function setCard(index: number, card: unknown) {
  const element = (card as ComponentPublicInstance | null)?.$el
  if (element instanceof Element) cards.set(index, element)
  else cards.delete(index)
}
const placeholderSize = ref<CSSProperties>({})
watch(
  () => panels?.enlargedPanelId.value,
  (enlargedId) => {
    const index = [...cards.keys()].find((key) => panelId(key) === enlargedId)
    const box = cards.get(index ?? -1)?.getBoundingClientRect()
    if (box) {
      placeholderSize.value = {
        minWidth: `${box.width}px`,
        minHeight: `${box.height}px`,
      }
    }
  },
)

const activeActionId = ref<string>()
function onDashboardAction(action: SsdActionResult) {
  activeActionId.value = action.actionId
  actionEventBus.value = {
    trigger: actionEventBus.value.trigger + 1,
    payload: {
      actionId: action.actionId,
      charts: action.charts,
      map: action.map,
    },
  }
}

const actionEventBus = ref<DashboardActionEventBus>({
  trigger: 0,
  payload: {},
})

function getDashboardItem(items: WebOCDashboardItem[]) {
  const _actionId = activeActionId.value
  if (_actionId === undefined) return items[0]

  const foundItem = items.find((item) => item.actionIds?.includes(_actionId))
  return foundItem ?? items[0]
}
</script>

<style scoped>
/* Over the area of the dashboard, which does not scroll, on top of the other
   panels */
.dashboard-panel--enlarged {
  position: absolute;
  inset: 0;
  z-index: 1;
}

.dashboard-panel--hidden {
  visibility: hidden;
}

/* Out of sight is not a reason to keep spinners and transitions running */
.dashboard-panel--hidden :deep(*) {
  animation-play-state: paused;
}
</style>
