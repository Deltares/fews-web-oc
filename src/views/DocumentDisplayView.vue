<template>
  <span v-if="isLoading" class="tw:text-center"></span>
  <ProductsBrowserView
    v-else-if="isDocumentBrowser(config)"
    :config="config"
    :productKey="productKey"
  />
  <!-- A new view per display, so the report of the previous one is gone -->
  <ProductReportView
    v-else-if="isReportDisplay(config)"
    :key="config.id"
    :config="config"
  />
  <ProductsComposeView
    v-else-if="isComposeDisplay(config)"
    class="tw:overflow-auto"
    :config="config"
    :productKey="productKey"
  />
  <span v-else-if="config" class="tw:text-center">
    {{ t('documents.displayNotSupported') }}
  </span>
</template>

<script setup lang="ts">
import ProductsBrowserView from '@/components/products/ProductsBrowserView.vue'
import { useI18n } from 'vue-i18n'
import ProductsComposeView from '@/components/products/ProductsComposeView.vue'
import {
  isDocumentBrowser,
  isReportDisplay,
  isComposeDisplay,
} from '@/lib/products/documentDisplay'
import { type TopologyNode } from '@deltares/fews-pi-requests'
import ProductReportView from './ProductReportView.vue'
import { useDocumentDisplay } from '@/services/useDocumentDisplay'

const { t } = useI18n()

interface Props {
  nodeId?: string | string[]
  topologyNode?: TopologyNode
  productKey?: string
}

const props = defineProps<Props>()

const { documentDisplay: config, isLoading } = useDocumentDisplay(
  () => props.topologyNode?.documentDisplayId,
)
</script>
