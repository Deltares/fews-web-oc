<template>
  <LogSidePanelComponent
    v-if="logDisplay"
    :logDisplay="logDisplay"
    :taskRunId="taskRunId"
    :noteGroup="noteGroup"
    :key="logDisplay.id"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import LogSidePanelComponent from '@/components/logdisplay/LogSidePanelComponent.vue'
import { type TopologyNode } from '@deltares/fews-pi-requests'
import { usePiForecasterNotes } from '@deltares/fews-web-oc-composables'
import { useLogDisplay } from '@/services/useLogDisplay'

interface Props {
  topologyNode?: TopologyNode
  logDisplayId: string | undefined
  taskRunId?: string
}

const props = defineProps<Props>()

interface Emits {
  close: []
}
const emit = defineEmits<Emits>()

const { logDisplay } = useLogDisplay(() => props.logDisplayId)
const { noteGroups } = usePiForecasterNotes({
  filter: () => {
    const noteGroupId = logDisplay.value?.manualLog?.noteGroupId
    return noteGroupId ? { noteGroupId } : undefined
  },
})
const noteGroup = computed(() => noteGroups.value[0])
</script>
