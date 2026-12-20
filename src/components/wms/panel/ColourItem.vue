<template>
  <span class="colour-item">
    <span class="colour-item__content">
      <span class="colour-item__title">{{ item.title }}</span>
      <ColourStrip
        v-if="item.useGradients !== false"
        :colourMap="item.colourMap"
        :useGradients="item.useGradients"
        class="tw:my-1"
      />
      <ColourLegendTable
        v-else
        class="tw:mt-1"
        :colourMap="item.colourMap"
        horizontal
        hideLabels
        style="max-width: 250px"
      />
    </span>
    <slot name="append" />
  </span>
</template>

<script setup lang="ts">
import ColourStrip from '@/components/wms/ColourStrip.vue'
import ColourLegendTable from '@/components/wms/ColourLegendTable.vue'
import type { ColourScale } from '@/stores/colourScales'

interface Props {
  item: ColourScale
}
defineProps<Props>()
</script>

<style scoped>
.colour-item {
  display: flex;
  align-items: center;
  gap: var(--ui-control-gap);
  min-width: 0;
  text-align: start;
}

.colour-item__content {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  flex-direction: column;
}

.colour-item__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
