<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <UiCardTitle>Import/Export Status</UiCardTitle>
    <ImportExportStatusComponent :timeOut="1000" class="tw:overflow-y-auto" />
  </div>
</template>

<script setup lang="ts">
import UiCardTitle from '@/components/ui/card/UiCardTitle.vue'

import ImportExportStatusComponent from '@/components/systemmonitor/ImportExportStatusComponent.vue'
</script>
