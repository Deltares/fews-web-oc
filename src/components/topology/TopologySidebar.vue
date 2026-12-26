<template>
  <p
    v-if="thresholdCountsNotice"
    role="status"
    class="threshold-counts-notice tw:m-0 tw:flex-none tw:px-3 tw:py-1 tw:text-sm tw:text-muted"
  >
    {{ thresholdCountsNotice }}
  </p>
  <HierarchicalMenu v-model:active="active" :type="menuType" :items="items" />
</template>

<script setup lang="ts">
import HierarchicalMenu from '@/components/general/HierarchicalMenu.vue'
import { type ColumnItem } from '@/components/general/ColumnItem'
import { recursiveUpdateNode } from '@/lib/topology/nodes'
import { useNodesStore } from '@/stores/nodes'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useWorkflowsStore } from '@/stores/workflows'
import { type TopologyNode } from '@deltares/fews-pi-requests'
import type { NodeCrossingCount } from '@/lib/thresholds/model'
import { watch, ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { toCheckedTime } from '@/lib/thresholds/checkedTime'

interface Props {
  nodeId?: string | string[]
  topologyId?: string
  topologyNode?: TopologyNode
  showActiveThresholdCrossingsForFilters?: boolean
  showLeafNodesAsButton?: boolean
  subNodes?: TopologyNode[]
  thresholds?: NodeCrossingCount[]
}
const props = defineProps<Props>()

const workflowsStore = useWorkflowsStore()
const taskRunsStore = useTaskRunsStore()
const taskRunColorsStore = useTaskRunColorsStore()
const nodesStore = useNodesStore()
const settings = useUserSettingsStore()
const warningLevelsStore = useWarningLevelsStore()
const { t } = useI18n()

// Why the menu has no counts, or counts that are out of date
const thresholdCountsNotice = computed(() => {
  if (!props.showActiveThresholdCrossingsForFilters) return undefined
  const { status, stale, checkedAt } = warningLevelsStore.allNodes
  if (status === 'failed') return t('thresholds.countsNotAvailable')
  if (!stale) return undefined
  return t('thresholds.countsNotUpdated', { time: toCheckedTime(checkedAt) })
})

const active = ref<string>()
watch([() => nodesStore.activeNodeId, active], () => {
  // Clear the bounding box and stop drawing when we switch nodes while selecting a bounding box.
  workflowsStore.boundingBox = null
  workflowsStore.isDrawingBoundingBox = false
  workflowsStore.coordinate = null
  workflowsStore.isSelectingCoordinate = false

  taskRunColorsStore.clearColors()
  taskRunsStore.clearSelectedTaskRuns()
})

const menuType = computed(() => {
  const configured = settings.get('ui.hierarchical-menu-style')?.value as string
  return configured ?? 'auto'
})

watch(
  () => props.nodeId,
  () => {
    if (props.nodeId) {
      if (typeof props.nodeId === 'string' && active.value !== props.nodeId) {
        active.value = props.nodeId
      } else if (
        Array.isArray(props.nodeId) &&
        active.value !== props.nodeId[0]
      ) {
        active.value = props.nodeId[0]
      }
    }
  },
  { immediate: true },
)

const items = computed<ColumnItem[]>(() =>
  recursiveUpdateNode(
    props.subNodes ?? [],
    props.thresholds,
    props.showActiveThresholdCrossingsForFilters,
    props.topologyId,
    props.showLeafNodesAsButton,
  ),
)
</script>

<style scoped>
/* A collapsed rail only has room for icons */
:global([data-rail]:not([data-expanded]) .threshold-counts-notice) {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
}
</style>
