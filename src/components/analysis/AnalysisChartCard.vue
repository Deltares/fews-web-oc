<template>
  <div>
    <UiCardTitle class="tw:flex tw:items-center">
      <EditableTitle
        :model-value="chart.title"
        class="tw:ml-2"
        @update:model-value="updateTitle"
      />
      <UiSpacer />
      <UiMenu>
        <UiMenuTrigger aria-label="Chart actions">
          <UiIcon name="mdi-dots-horizontal" />
        </UiMenuTrigger>
        <UiMenuContent>
          <UiMenuItem value="Edit" @select="emit('edit')">
            <UiIcon name="mdi-pencil" />
            Edit
          </UiMenuItem>
          <UiMenuItem value="Download" @select="emit('download')">
            <UiIcon name="mdi-download" />
            Download
          </UiMenuItem>
          <UiMenuItem value="Save as Image" @select="emit('saveAsImage')">
            <UiIcon name="mdi-image" />
            Save as Image
          </UiMenuItem>
          <UiMenuItem value="Remove" @select="emit('remove')">
            <UiIcon name="mdi-delete" />
            Remove
          </UiMenuItem>
        </UiMenuContent>
      </UiMenu>
    </UiCardTitle>
    <slot />
  </div>
</template>

<script setup lang="ts">
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiMenuTrigger from '@/components/ui/menu/UiMenuTrigger.vue'
import UiMenuItem from '@/components/ui/menu/UiMenuItem.vue'
import UiMenuContent from '@/components/ui/menu/UiMenuContent.vue'
import { UiMenu } from '@/components/ui/menu'
import UiCardTitle from '@/components/ui/card/UiCardTitle.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import EditableTitle from '@/components/general/EditableTitle.vue'
import type { Chart } from '@/lib/analysis'

interface Props {
  chart: Chart
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:chart': [chart: Chart]
  edit: []
  remove: []
  download: []
  saveAsImage: []
}>()

function updateTitle(title: string) {
  emit('update:chart', { ...props.chart, title })
}
</script>

<style scoped>
:deep(.chart-container) {
  min-height: 332px;
}
</style>
