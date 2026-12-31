<template>
  <div class="tw:flex tw:flex-row tw:h-full tw:w-full">
    <!--
      An overlay below 1280px: next to the 320px main drawer a 650px drawer
      would leave no room for the product
    -->
    <UiNavigationDrawer
      v-model:open="drawer"
      :width="650"
      :temporary="lgAndDown"
      :label="t('products.products')"
    >
      <ProductsBrowserTable
        v-if="tableConfig"
        :products="filteredProducts"
        :config="tableConfig"
        class="tw:w-full tw:h-full"
        :productKey="productKey"
        :loading="isLoading"
        @refresh="refresh()"
      >
        <template #footer>
          <UiDivider />
          <UiListItem>
            {{
              t('sidePanel.lastUpdated', {
                time: toHumanReadableDateTime(lastUpdated),
              })
            }}
            <template #append>
              <UiIconButton
                icon="mdi-refresh"
                :loading="isLoading"
                @click="refresh()"
                :label="t('sidePanel.refresh')"
              />
            </template>
          </UiListItem>
        </template>
        <template #prepend="{ headers }">
          <UploadProductForm
            v-if="showUploadProductForm"
            :type="canUpload ? 'upload' : 'new'"
            :sourceId="sourceId"
            :areaId="areaId"
            :author="userName"
            :viewPeriod="viewPeriod"
            :compose="compose"
            @saved="refresh()"
            @close="showUploadProductForm = false"
          />
          <tr v-else-if="canUpload || canCreateNew">
            <td :colspan="headers[0].length" class="tw:ps-4 tw:py-2">
              <UiButton
                prepend-icon="mdi-plus"
                size="sm"
                variant="tonal"
                @click="showUploadProductForm = true"
              >
                {{ t(canUpload ? 'products.upload' : 'products.new') }}
              </UiButton>
            </td>
          </tr>
        </template>
      </ProductsBrowserTable>
    </UiNavigationDrawer>
    <ProductViewer
      :product="selectedProduct"
      :productKey="productKey"
      :editPermissions="editPermissions"
      :refresh="refresh"
      :addSaved="addSaved"
      @saved="showSaved"
    >
      <template #toolbar-start>
        <UiIconButton
          :icon="drawer ? 'mdi-menu-open' : 'mdi-menu-close'"
          :label="t('products.toggle')"
          @click="drawer = !drawer"
        />
      </template>
    </ProductViewer>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiNavigationDrawer } from '@/components/ui/drawer'
import { computed, ref, watch, watchEffect } from 'vue'
import ProductsBrowserTable, {
  type ProductBrowserTableConfig,
} from '@/components/products/ProductsBrowserTable.vue'
import UploadProductForm from '@/components/products/UploadProductForm.vue'
import ProductViewer from '@/components/products/ProductViewer.vue'
import { DocumentRelativeViewPeriod } from '@deltares/fews-pi-requests'
import { useProducts } from '@/services/useProducts'
import type {
  ArchiveProduct,
  ArchiveProductSet,
  DocumentCompose,
} from '@/lib/products/documentDisplay'
import { toHumanReadableDateTime } from '@/lib/date'
import { compareVersions } from '@/lib/products'
import {
  type IntervalItem,
  periodToIntervalItem,
} from '@/lib/TimeControl/interval'
import { configManager } from '@/services/application-config'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { useCurrentUser } from '@/services/useCurrentUser'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useRoute, useRouter } from 'vue-router'

const { lgAndDown } = useBreakpoints()
const { t } = useI18n()

interface Props {
  tableConfig?: ProductBrowserTableConfig
  archiveProducts?: ArchiveProduct[]
  archiveProductSets?: ArchiveProductSet[]
  relativeViewPeriod?: DocumentRelativeViewPeriod
  editPermissions?: boolean
  showAllVersions?: boolean
  productKey?: string
  compose?: DocumentCompose[]
}

const {
  tableConfig,
  archiveProducts = [],
  archiveProductSets = [],
  relativeViewPeriod,
  editPermissions = false,
  productKey,
  showAllVersions = false,
  compose = [],
} = defineProps<Props>()

const selectedProduct = computed(() =>
  filteredProducts.value.find((p) => p.key === productKey),
)

const route = useRoute()
const router = useRouter()
const viewPeriod = ref<IntervalItem>({})
const drawer = ref(!lgAndDown.value)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const canUpload = computed(() => archiveProductSets.length > 0)

const showUploadProductForm = ref(false)

const { userName } = useCurrentUser()

const canCreateNew = computed(() => {
  return compose.length > 0
})

const archiveProductConfig = computed(() => {
  if (archiveProducts.length) return archiveProducts
  if (archiveProductSets.length) return archiveProductSets
  return []
})

const sourceId = computed(() => {
  if (archiveProducts.length) return archiveProducts[0].sourceId || ''
  return archiveProductSets[0].constraints?.sourceId || 'weboc'
})
const areaId = computed(() => {
  if (archiveProducts.length) return archiveProducts[0].areaId || ''
  return archiveProductSets[0].constraints?.areaId || 'weboc'
})

const { products, refresh, addSaved, lastUpdated, isLoading } = useProducts(
  baseUrl,
  viewPeriod,
  archiveProductConfig,
)

const filteredProducts = computed(() => {
  if (showAllVersions) {
    return products.value.toReversed()
  }
  const latestMap = new Map<string, ProductMetaDataType>()
  for (const product of products.value) {
    const existing = latestMap.get(product.timeZero)
    if (!existing || compareVersions(product.version, existing.version) > 0) {
      latestMap.set(product.timeZero, product)
    }
  }
  return Array.from(latestMap.values()).toReversed()
})

watchEffect(() => {
  if (relativeViewPeriod) {
    viewPeriod.value = periodToIntervalItem(relativeViewPeriod)
  }
})

watch(
  () => filteredProducts.value,
  () => {
    if (productKey) return
    if (!filteredProducts.value.length) return

    const firstProductMetaData = filteredProducts.value[0]
    router.push({
      name: route.name,
      params: {
        ...route.params,
        productKey: firstProductMetaData.key,
      },
      query: route.query,
      hash: route.hash,
    })
  },
)

function showSaved(relativePathMetaDataFile: string) {
  const saved = filteredProducts.value.find(
    (product) => product.relativePathMetaDataFile === relativePathMetaDataFile,
  )
  if (!saved) return
  router.replace({
    name: route.name,
    params: { ...route.params, productKey: saved.key },
  })
}
</script>
