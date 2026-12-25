<template>
  <Teleport v-if="url !== null" to="#sidepanel-prepend-teleport-target" defer>
    <UiIconButton
      icon="mdi-home"
      :label="$t('sidePanel.home')"
      size="sm"
      @click="goHome"
    />
  </Teleport>

  <iframe
    ref="frame"
    v-if="url !== null"
    :src="url"
    title="Information Document"
    class="tw:w-full tw:h-full tw:m-0 tw:p-0 tw:border-none"
    @load="restoreFrameStyles"
  ></iframe>
  <div v-else class="tw:p-4 tw:text-muted">
    <span>No information document configured</span>
  </div>
</template>
<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'

import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, useTemplateRef } from 'vue'

import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { getResourcesStaticUrl } from '@/lib/fews-config'

interface Props {
  topologyNode?: TopologyNode
}
const props = defineProps<Props>()

const frame = useTemplateRef('frame')

const url = computed<string | null>(() => {
  const resource = props.topologyNode?.documentFile
  if (!resource) return null

  return getResourcesStaticUrl(resource)
})

function goHome(): void {
  if (frame.value === null || url.value === null) return
  // When navigating with links in an iframe, the "src" attribute will not
  // change. We remove the src attribute and set it again to navigate back to
  // the home page.
  frame.value.removeAttribute('src')
  frame.value.src = url.value
}
</script>
