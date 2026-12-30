<template>
  <div>
    <UiCardTitle class="tw:flex tw:items-center">
      <EditableTitle
        :model-value="chart.title"
        class="tw:ml-2"
        @update:model-value="updateTitle"
      />
      <UiSpacer />
      <slot name="actions" />
      <template v-if="actions.length <= 2">
        <UiIconButton
          v-for="action in actions"
          :key="action.label"
          size="sm"
          :icon="action.icon"
          :label="action.label"
          :disabled="action.disabled"
          @click="action.run"
        />
      </template>
      <UiMenu v-else>
        <UiMenuTrigger :aria-label="t('analysis.chartActions')">
          <UiIcon name="mdi-dots-horizontal" />
        </UiMenuTrigger>
        <UiMenuContent>
          <UiMenuItem
            v-for="action in actions"
            :key="action.label"
            :value="action.label"
            :disabled="action.disabled"
            @select="action.run"
          >
            <UiIcon :name="action.icon" />
            {{ action.label }}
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
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { Chart } from '@/lib/analysis'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  chart: Chart
  /** Whether the chart can be saved and copied as an image */
  saveImage?: boolean
  copyImage?: boolean
  /** Whether an image is being made */
  imageBusy?: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<{
  'update:chart': [chart: Chart]
  edit: []
  remove: []
  download: []
  saveAsImage: []
  copyImage: []
}>()

// Only plots can be edited, downloaded and saved as an image
const actions = computed(() => {
  const isPlot =
    props.chart.type === 'filter' || props.chart.type === 'correlation'
  return [
    {
      icon: 'mdi-pencil',
      label: t('analysis.edit'),
      run: () => emit('edit'),
      hidden: !isPlot,
    },
    {
      icon: 'mdi-download',
      label: t('download.download'),
      run: () => emit('download'),
      hidden: !isPlot,
    },
    {
      icon: 'mdi-content-copy',
      label: t('charts.image.copy'),
      run: () => emit('copyImage'),
      disabled: props.imageBusy,
      hidden: !isPlot || !props.copyImage,
    },
    {
      icon: 'mdi-image-outline',
      label: t('charts.image.save'),
      run: () => emit('saveAsImage'),
      disabled: props.imageBusy,
      hidden: !isPlot || !props.saveImage,
    },
    {
      icon: 'mdi-delete',
      label: t('analysis.remove'),
      run: () => emit('remove'),
    },
  ].filter((action) => !action.hidden)
})

function updateTitle(title: string) {
  emit('update:chart', { ...props.chart, title })
}
</script>

<style scoped>
:deep(.chart-v5:not(.collapsed) .chart-body),
:deep(.chart-with-chips .chart-container) {
  min-height: 332px;
}
</style>
