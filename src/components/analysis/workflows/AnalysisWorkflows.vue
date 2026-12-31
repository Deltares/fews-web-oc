<template>
  <div class="tw:flex tw:flex-col tw:h-full">
    <UiTabs
      v-model="selectedFunction"
      class="tw:h-full"
      align="center"
      :label="t('analysis.workflows')"
      :items="tabs"
    >
      <UiTabPanel
        v-for="tab in tabs"
        :key="tab.value"
        :value="tab.value"
        class="tw:min-h-0 tw:flex-1 tw:overflow-auto"
      >
        <AnalysisWorkflow
          v-if="
            activeWorkflowToolbox &&
            selectedFunction === activeWorkflowToolbox.id
          "
          :key="activeWorkflowToolbox?.id"
          :customToolBox="activeWorkflowToolbox"
          @addChart="emit('addChart', $event)"
        />
      </UiTabPanel>
    </UiTabs>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiTabs from '@/components/ui/tabs/UiTabs.vue'
import UiTabPanel from '@/components/ui/tabs/UiTabPanel.vue'
import AnalysisWorkflow from '@/components/analysis/workflows/AnalysisWorkflow.vue'
import { computed, ref, watch } from 'vue'
import type { CollectionEmits } from '@/lib/analysis'
import type { ToolboxWorkflow } from '@deltares/fews-pi-requests'

interface Props {
  workflows: ToolboxWorkflow[]
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<CollectionEmits>()

const activeWorkflowToolbox = computed(() =>
  props.workflows.find((toolbox) => toolbox.id === selectedFunction.value),
)

const tabs = computed(() => {
  return props.workflows.map((item) => ({
    value: item.id,
    icon: item.iconId,
    label: item.name,
  }))
})

const selectedFunction = ref(tabs.value[0]?.value)

watch(tabs, resetSelectedFunction)
function resetSelectedFunction() {
  selectedFunction.value = tabs.value[0]?.value
}
</script>
