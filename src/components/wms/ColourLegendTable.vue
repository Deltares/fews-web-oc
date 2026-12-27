<template>
  <div class="legend-grid" :class="{ horizontal }">
    <div
      v-for="item in colourMap"
      :key="item.label"
      class="legend-item"
      :class="{ 'legend-item--marked': item === marked }"
    >
      <div class="box" :style="{ backgroundColor: item.color }" />
      <div v-if="!hideLabels" class="legend-label">{{ item.label }}</div>
      <!-- The readout says the value itself -->
      <span
        v-if="item === marked"
        class="legend-item__mark"
        data-testid="scale-mark"
        aria-hidden="true"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ColourMap } from '@deltares/fews-wms-requests'

import { computed } from 'vue'
import { findClass } from '@/lib/legend/legendInfo'

interface Props {
  colourMap: ColourMap
  horizontal?: boolean
  hideLabels?: boolean
  /** A value whose class is pointed at */
  mark?: number
}

const props = defineProps<Props>()

const marked = computed(() => findClass(props.colourMap, props.mark))
</script>

<style scoped>
.box {
  height: 20px;
  width: 20px;
  border: 1px solid var(--ui-muted);
}

.legend-label {
  font-size: 0.825em;
}

.legend-grid {
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: 4px;
}

.legend-grid.horizontal {
  flex-direction: row;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.legend-item--marked {
  font-weight: 600;
}

/* An arrow to the class, so that it is not told by the weight only */
.legend-item__mark {
  flex: none;
  border-block: 5px solid transparent;
  border-inline-end: 8px solid currentColor;
}
</style>
