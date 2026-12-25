<template>
  <UiCard
    v-for="(element, index) in group.elements"
    :key="index"
    :style="{ gridArea: element.gridTemplateArea }"
    class="tw:flex tw:flex-col"
    variant="outlined"
  >
    <DashboardItem
      v-if="element.items"
      :item="getDashboardItem(element.items, activeActionId)"
      :siblings="element.items"
      :actionEventBus="actionEventBus"
      :settings="settings"
      @dashboardAction="onDashboardAction($event, group.elements)"
      @navigate="emit('navigate', $event)"
    />
  </UiCard>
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
import { ref, useTemplateRef } from 'vue'
import type { SsdActionResult } from '@deltares/fews-ssd-requests'
import {
  hasActionParamsForItem,
  type DashboardActionEventBus,
} from '@/lib/topology/dashboardActions'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { provideMapSync } from '@/services/useMapSync'
import { provideSelectedElevation } from '@/services/useSelectedElevation'
import type { NavigateRoute } from '@/lib/router'

interface Props {
  group: WebOCDashboardGroup
  settings?: ComponentSettings
}

defineProps<Props>()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

// Provide group level shared state
provideMapSync()
provideSelectedElevation()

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
