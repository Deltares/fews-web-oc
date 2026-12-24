<template>
  <LogDisplayComponent
    v-if="logDisplay"
    :key="logDisplay.id"
    :logDisplay="logDisplay"
    :noteGroup
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import LogDisplayComponent from './LogDisplayComponent.vue'
import { usePiForecasterNotes } from '@deltares/fews-web-oc-composables'
import { useLogDisplay } from '@/services/useLogDisplay'

interface Props {
  logDisplayId?: string
}

const props = defineProps<Props>()

const { logDisplay } = useLogDisplay(() => props.logDisplayId)
const { noteGroups } = usePiForecasterNotes({
  filter: () => {
    const noteGroupId = logDisplay.value?.manualLog?.noteGroupId
    return noteGroupId ? { noteGroupId } : undefined
  },
})
const noteGroup = computed(() => noteGroups.value[0])
</script>
