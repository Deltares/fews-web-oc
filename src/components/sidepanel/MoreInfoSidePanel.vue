<template>
  <Teleport v-if="url !== null" to="#sidepanel-prepend-teleport-target" defer>
    <UiIconButton
      icon="mdi-home"
      :label="t('sidePanel.home')"
      size="bar"
      @click="goHome"
    />
    <OriginalPaperButton v-if="isDimmable" compact size="bar" />
  </Teleport>

  <iframe
    ref="frame"
    v-if="url !== null"
    :src="url"
    :title="t('sidePanel.informationDocument')"
    class="tw:w-full tw:h-full tw:m-0 tw:p-0 tw:border-none"
    :class="paperClass"
    @load="(restoreFrameStyles($event), onPaperLoad($event))"
  ></iframe>
  <div v-else class="tw:p-4 tw:text-muted">
    <span>{{ t('sidePanel.noInformationDocument') }}</span>
  </div>
</template>
<script setup lang="ts">
import OriginalPaperButton from '@/components/general/OriginalPaperButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'

import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { getResourcesStaticUrl } from '@/lib/fews-config'
import { useDocumentPaper } from '@/services/useDocumentPaper'

const { t } = useI18n()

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

const isDimmable = ref(false)
const { paperClass, onPaperLoad } = useDocumentPaper({
  src: () => url.value,
  onDimmable: (value) => (isDimmable.value = value),
  markDark: true,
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
