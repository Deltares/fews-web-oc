<template>
  <span
    :ref="(element) => draw(element, symbol)"
    class="legend-symbol tw:inline-flex tw:shrink-0"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
/** The line, marker or area of a series, as in the plot */
import {
  createLegendSwatch,
  type LegendEntry,
} from '@deltares/fews-web-oc-charts'

defineProps<{ symbol: LegendEntry['symbol'] }>()

// While it is rendered, not after it: the legend measures its entries
function draw(element: unknown, symbol: LegendEntry['symbol']) {
  if (element instanceof HTMLElement) {
    element.replaceChildren(createLegendSwatch(symbol))
  }
}
</script>
