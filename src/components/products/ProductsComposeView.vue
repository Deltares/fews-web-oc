<template>
  <ProductView
    :productKey="productKey"
    :tableConfig="tableLayout"
    :archiveProducts="archiveProducts"
    :relativeViewPeriod="config?.relativeViewPeriod"
    :editPermissions="config?.editPermissions"
    :compose="config.compose"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DisplayCompose } from '@/lib/products'
import ProductView from '@/components/products/ProductView.vue'
import { computed } from 'vue'
import type { ProductBrowserTableConfig } from '@/components/products/ProductsBrowserTable.vue'

interface Props {
  config: DisplayCompose
  productKey?: string
}

const { config, productKey } = defineProps<Props>()

const archiveProducts = computed(() => {
  return config?.compose?.map((item) => item.archiveProduct) ?? []
})

const { t } = useI18n()

const tableLayout = computed<ProductBrowserTableConfig>(() => ({
  preview: false,
  type: 'table',
  headers: [
    {
      title: t('products.headers.name'),
      attribute: 'name',
    },
    {
      title: t('products.headers.author'),
      attribute: 'author',
    },
    {
      title: t('products.headers.creationTime'),
      property: 'timeZero',
    },
  ],
}))
</script>
