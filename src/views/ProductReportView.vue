<template>
  <ProductViewer
    ref="viewer"
    class="tw:w-full"
    :product="selectedProduct"
    :editPermissions="config?.editPermissions"
    :refresh="refresh"
    :addSaved="addSaved"
    @saved="showSaved"
  >
    <template #toolbar-end>
      <UiMenu v-if="selectedProduct">
        <UiMenuTrigger>
          {{ productLabel(selectedProduct) }}
          <UiIcon name="mdi-chevron-down" />
        </UiMenuTrigger>
        <UiMenuContent>
          <UiMenuItem
            v-for="item in reportProducts"
            :key="item.key"
            @select="lastSelected = item"
          >
            {{ productLabel(item) }}
          </UiMenuItem>
        </UiMenuContent>
      </UiMenu>
    </template>
    <template #placeholder="{ isLoading: isProductLoading }">
      <!-- On the surface of the page, there is no paper on the canvas -->
      <div class="tw:absolute tw:inset-0 tw:bg-(--ui-surface)">
        <ReportViewState
          :state="placeholderState(isProductLoading)"
          @retry="retryList()"
        />
      </div>
    </template>
  </ProductViewer>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import ProductViewer from '@/components/products/ProductViewer.vue'
import { sortProducts } from '@/components/products/productTools'
import ReportViewState, {
  type ReportViewStatus,
} from '@/components/reports/ReportViewState.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuTrigger,
} from '@/components/ui/menu'
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import type { ReportDisplay } from '@/lib/products/documentDisplay'
import { periodToIntervalItem } from '@/lib/TimeControl/interval'
import { configManager } from '@/services/application-config'
import { useProducts } from '@/services/useProducts'
import type { ProductMetaDataType } from '@/services/useProducts/types'

interface Props {
  config?: ReportDisplay
  showAllVersions?: boolean
}

const { showAllVersions = false, config } = defineProps<Props>()

const viewer = useTemplateRef('viewer')
const { t } = useI18n()

const viewPeriod = computed(() =>
  config?.relativeViewPeriod
    ? periodToIntervalItem(config.relativeViewPeriod)
    : {},
)
const archiveProductConfig = computed(() =>
  config?.report.archiveProduct ? [config.report.archiveProduct] : [],
)

const { products, refresh, addSaved, isLoading, error } = useProducts(
  configManager.get('VITE_FEWS_WEBSERVICES_URL'),
  viewPeriod,
  archiveProductConfig,
)

const reportProducts = computed(() => {
  // The request cannot ask for an area or a source
  const { areaId, sourceId } = config?.report.archiveProduct ?? {}
  const configured = products.value.filter(
    (product) =>
      (!areaId || product.areaId === areaId) &&
      (!sourceId || product.sourceId === sourceId),
  )
  return sortProducts(configured, showAllVersions)
})

// By product and not by position, as the list changes with the period and after
// saving. A saved report is a new version, with a new key and the same T0.
const lastSelected = shallowRef<ProductMetaDataType>()
const selectedProduct = computed(() => {
  const list = reportProducts.value
  const last = lastSelected.value
  return (
    list.find((product) => product.key === last?.key) ??
    list.find((product) => product.timeZero === last?.timeZero) ??
    list[0]
  )
})
watch(selectedProduct, (product) => {
  if (product) lastSelected.value = product
})

function showSaved(relativePathMetaDataFile: string) {
  const saved = reportProducts.value.find(
    (product) => product.relativePathMetaDataFile === relativePathMetaDataFile,
  )
  if (saved) lastSelected.value = saved
}

function productLabel(product: ProductMetaDataType) {
  const time = formatDisplayDateOrText(product.timeZero, 'dateTime')
  return t('products.version', { time, version: product.version })
}

function placeholderState(isProductLoading: boolean): ReportViewStatus {
  if (error.value && !selectedProduct.value) return 'reports-error'
  if (isProductLoading) return 'loading'
  return isLoading.value && !selectedProduct.value ? 'loading' : 'empty'
}

async function retryList() {
  // The button goes away, and the focus with it
  viewer.value?.focus()
  // The view shows a failure
  await refresh().catch(() => {})
}
</script>
