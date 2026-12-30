<template>
  <iframe
    v-if="src"
    class="w-100 h-100 web-display__iframe"
    :src="src"
    :title="t('layout.viewNames.html-display')"
  ></iframe>
</template>

<script setup lang="ts">
import { TopologyNode } from '@deltares/fews-pi-requests'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  nodeId?: string | string[]
  topologyNode?: TopologyNode
}

const props = defineProps<Props>()
const src = computed(() => {
  return props.topologyNode?.embedUrl ?? ''
})
</script>

<style scoped>
.web-display__iframe {
  border: none;
}
</style>
