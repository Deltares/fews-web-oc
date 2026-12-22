<template>
  <div
    v-if="visibleDisplayTabs.length > 1"
    class="overflow-visible d-flex position-relative"
  >
    <div class="icon-group__underlay"></div>
    <v-btn
      variant="text"
      size="small"
      v-for="tab in visibleDisplayTabs"
      :key="tab.id"
      :value="tab.type"
      :href="tab.href"
      :target="tab.target"
      :to="tab.to"
      :icon="tab.icon"
      :aria-label="tab.title"
      :title="tab.title"
      ><UiIcon :name="tab.icon" size="1.75em"
    /></v-btn>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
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
}

const props = defineProps<Props>()

const displayTabs = ref<DisplayTab[]>([])
const visibleDisplayTabs = computed(() =>
  filterDisplayTabs(displayTabs.value, props.settings),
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
.icon-group__underlay {
  position: absolute;
  background-color: currentColor;
  opacity: var(--v-activated-opacity); /* hidden by default */
  transition: opacity 0.18s ease;
  inset: 0; /* fill the container */
  border-radius: 20px;
}
</style>
