<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <!-- In a dashboard panel the title row has the buttons of the panel -->
    <div ref="titleRow" class="tw:flex tw:items-center tw:pe-1">
      <UiCardTitle class="tw:min-w-0 tw:flex-1 tw:truncate"
        >Import/Export Status</UiCardTitle
      >
      <DashboardPanelActions />
    </div>
    <ImportExportStatusComponent :timeOut="1000" class="tw:overflow-y-auto" />
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import UiCardTitle from '@/components/ui/card/UiCardTitle.vue'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'

import ImportExportStatusComponent from '@/components/systemmonitor/ImportExportStatusComponent.vue'
import { providePanelRow } from '@/services/usePanelRow'

providePanelRow(useTemplateRef<HTMLElement>('titleRow'))
</script>
