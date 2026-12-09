<template>
  <v-menu transition="slide-y-transition" :close-on-content-click="false">
    <template #activator="{ props }">
      <ControlChip v-bind="props">
        <v-btn density="compact" icon>
          <UiIcon name="mdi-layers-outline" size="1.75em" />
        </v-btn>
      </ControlChip>
    </template>
    <slot></slot>
  </v-menu>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import ControlChip from '@/components/wms/ControlChip.vue'
</script>
