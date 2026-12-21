<template>
  <ControlChip>
    <MapControlPanel :label="t('wms.overlays')">
      <template #activator="{ props: activatorProps }">
        <UiIconButton
          v-bind="activatorProps"
          icon="mdi-layers-outline"
          :label="t('wms.overlays')"
        />
      </template>
      <slot></slot>
    </MapControlPanel>
  </ControlChip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ControlChip from '@/components/wms/ControlChip.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'

const { t } = useI18n()
</script>
