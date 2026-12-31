<template>
  <div v-if="whatIfScenarios.length || isLoadingScenarios" class="tw:shrink-0">
    <UiSelect
      :label="t('whatIfForm.selectScenario')"
      :model-value="selected?.id ?? null"
      :items="
        whatIfScenarios.map((item) => ({ value: item.id, label: item.name }))
      "
      @update:model-value="
        selected = whatIfScenarios.find((item) => item.id === $event)
      "
    />
    <UiProgressLinear
      v-if="isLoadingScenarios"
      :label="t('whatIfForm.loadingScenarios')"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiProgressLinear from '@/components/ui/progress/UiProgressLinear.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import { configManager } from '@/services/application-config'
import { useWhatIfScenarios } from '@/services/useWhatIfScenarios'
import { WhatIfScenarioDescriptor } from '@deltares/fews-pi-requests'
import { computed } from 'vue'

interface Props {
  whatIfTemplateId: string | undefined
  temporaryWhatIfScenarioName: string
}
const props = defineProps<Props>()
const { t } = useI18n()

const selected = defineModel<WhatIfScenarioDescriptor>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const { whatIfScenarios: allWhatIfScenarios, isLoading: isLoadingScenarios } =
  useWhatIfScenarios(baseUrl, () => props.whatIfTemplateId)

const whatIfScenarios = computed(() =>
  allWhatIfScenarios.value?.filter(
    (scenario) => scenario.name !== props.temporaryWhatIfScenarioName,
  ),
)
</script>
