<template>
  <template v-for="(element, index) in group.elements" :key="index">
    <UiCard
      :ref="(card) => setCard(index, card)"
      :style="
        isEnlarged(index)
          ? undefined
          : getPlace(index, element.gridTemplateArea)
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
        :item="getDashboardItem(element.items, activeActionId)"
        :siblings="element.items"
        :panel-id="panelId(index)"
        :actionEventBus="actionEventBus"
        :settings="settings"
        @dashboardAction="onDashboardAction($event, group.elements)"
        @navigate="emit('navigate', $event)"
      />
    </UiCard>
    <!-- Keeps the place of the enlarged panel in the grid -->
    <div
      v-if="isEnlarged(index)"
      :style="{
        ...(columnHeights ? undefined : placeholderSize),
        ...getPlace(index, element.gridTemplateArea),
      }"
    />
  </template>
  <!-- Renders a dialog only, no element in the grid -->
  <UnsavedWorkQuestion ref="unsavedWorkQuestion" />
</template>

<script setup lang="ts">
import UiCard from '@/components/ui/card/UiCard.vue'
import DashboardItem from '@/components/dashboard/DashboardItem.vue'
import UnsavedWorkQuestion from '@/components/reports/UnsavedWorkQuestion.vue'
import type {
  WebOCDashboardItem,
  WebOCDashboardGroup,
} from '@deltares/fews-pi-requests'
import {
  type ComponentPublicInstance,
  type CSSProperties,
  computed,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useResizeObserver } from '@vueuse/core'
import type { SsdActionResult } from '@deltares/fews-ssd-requests'
import {
  hasActionParamsForItem,
  type DashboardActionEventBus,
} from '@/lib/topology/dashboardActions'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { provideMapSync } from '@/services/useMapSync'
import { provideSelectedElevation } from '@/services/useSelectedElevation'
import { getPanelId, useDashboardPanels } from '@/services/useDashboardPanel'
import { columnPanelStyle } from '@/lib/dashboard/column'
import type { NavigateRoute } from '@/lib/router'

interface Props {
  group: WebOCDashboardGroup
  /** The position of the group in the dashboard, for the ids of its panels */
  groupIndex?: number
  settings?: ComponentSettings
  /** By the id of the panel, while the panels are in one column */
  columnHeights?: Map<string, number>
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
const panelId = (index: number) => getPanelId(props.groupIndex, index)
const getPlace = (index: number, gridArea?: string): CSSProperties =>
  props.columnHeights
    ? columnPanelStyle(props.columnHeights.get(panelId(index)) ?? 0)
    : { gridArea }
const isEnlarged = (index: number) =>
  panels?.enlargedPanelId.value === panelId(index)
// A hidden panel keeps its place and size: charts and maps do not lay out
// again for a width of 0, and are as they were when the panels come back
const isHidden = (index: number) =>
  panels?.enlargedPanelId.value !== undefined && !isEnlarged(index)

// The enlarged panel leaves the grid. A placeholder of the size the panel had
// keeps the rows and columns, and so the other panels, as they were. The
// size is a share of the grid, so that it follows when the dashboard resizes.
const cards = new Map<number, Element>()
function setCard(index: number, card: unknown) {
  const element = (card as ComponentPublicInstance | null)?.$el
  if (element instanceof Element) cards.set(index, element)
  else cards.delete(index)
}
const grid = shallowRef<HTMLElement | null>(null)
const gridSize = ref({ width: 0, height: 0 })
const placeholderShare = ref({ width: 0, height: 0 })
const placeholderSize = computed<CSSProperties>(() => ({
  minWidth: `${placeholderShare.value.width * gridSize.value.width}px`,
  minHeight: `${placeholderShare.value.height * gridSize.value.height}px`,
}))
function measureGrid() {
  const box = grid.value?.getBoundingClientRect()
  if (box) gridSize.value = { width: box.width, height: box.height }
}
useResizeObserver(grid, measureGrid)
watch(
  () => panels?.enlargedPanelId.value,
  (enlargedId) => {
    const index = [...cards.keys()].find((key) => panelId(key) === enlargedId)
    const card = cards.get(index ?? -1)
    const container = card?.parentElement
    if (!card || !container) return
    const box = card.getBoundingClientRect()
    const gridBox = container.getBoundingClientRect()
    if (gridBox.width === 0 || gridBox.height === 0) return
    placeholderShare.value = {
      width: box.width / gridBox.width,
      height: box.height / gridBox.height,
    }
    grid.value = container as HTMLElement
    measureGrid()
  },
)

const activeActionId = ref<string>()
const unsavedWorkQuestion = useTemplateRef('unsavedWorkQuestion')

function onDashboardAction(
  action: SsdActionResult,
  elements: WebOCDashboardGroup['elements'] = [],
) {
  // The items that the action replaces or moves to another location
  const changedItems = elements.flatMap(({ items }) => {
    if (!items) return []
    const item = getDashboardItem(items, activeActionId.value)
    const isChanged =
      item !== getDashboardItem(items, action.actionId) ||
      hasActionParamsForItem(action, item)
    return isChanged ? [item] : []
  })
  unsavedWorkQuestion.value?.ask(changedItems, () => applyAction(action))
}

function applyAction(action: SsdActionResult) {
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

function getDashboardItem(items: WebOCDashboardItem[], _actionId?: string) {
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
