<template>
  <AnalysisChartCard :chart="chart" v-bind="$attrs">
    <div class="tw:px-8 tw:flex tw:justify-center tw:items-center">
      <div
        class="product-container tw:mb-4 tw:flex tw:justify-center tw:overflow-y-auto tw:max-h-[400px] tw:max-w-[1000px] tw:w-full"
      >
        <Product :product="chart.product" />
      </div>
    </div>
  </AnalysisChartCard>
</template>

<script setup lang="ts">
import AnalysisChartCard from '@/components/analysis/AnalysisChartCard.vue'
import { ProductChart } from '@/lib/analysis'
import Product from '@/components/products/Product.vue'

interface Props {
  chart: ProductChart
}
defineProps<Props>()
</script>

<style scoped>
.product-container :deep(img) {
  width: 100%;
  height: auto;
  max-height: 100%;
  object-fit: contain;
}

.product-container :deep(iframe) {
  width: 100%;
  height: 400px;
}
</style>
