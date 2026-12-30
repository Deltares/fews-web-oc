<template>
  <div
    v-if="isLoading"
    class="tw:h-full tw:w-full tw:flex tw:justify-center tw:items-center"
  >
    <UiProgressCircular indeterminate color="primary" />
  </div>
  <UiAlert
    v-else-if="hasError"
    type="error"
    variant="tonal"
    :title="t('reports.loadErrorTitle')"
  />
  <template v-else-if="src">
    <img
      v-if="viewMode === 'img'"
      :src="src"
      :alt="props.product?.attributes.name ?? t('products.product')"
      :class="paperClass"
      @load="onPaperLoad"
    />
    <template v-if="['html', 'pdf', 'iframe'].includes(viewMode)">
      <iframe
        :src="src"
        :title="t('products.documentViewer')"
        :class="paperClass"
        @load="(restoreFrameStyles($event), onPaperLoad($event))"
      />
    </template>
  </template>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { configManager } from '@/services/application-config'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDocumentPaper } from '@/services/useDocumentPaper'
import { getProductURL } from '@/components/products/productTools'
import { fetchProductBlob } from '@/lib/products/requests'
import { getFileExtension, getViewMode } from '@/lib/products'

interface Props {
  product: ProductMetaDataType | undefined
}
const props = defineProps<Props>()
const emit = defineEmits<{
  /** Whether the button for the original paper is of use */
  dimmable: [isDimmable: boolean]
}>()
const { t } = useI18n()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const productUrl = computed(() => getProductURL(baseUrl, props.product))
const viewMode = computed(() =>
  getViewMode(getFileExtension(props.product?.relativePathProducts[0])),
)

const isLoading = ref(true)
const hasError = ref(false)
const src = ref('')
const { paperClass, onPaperLoad } = useDocumentPaper({
  src: () => src.value,
  onDimmable: (isDimmable) => emit('dimmable', isDimmable),
})
// Only the answer of the last request counts
let latestRequest = 0

watch(
  productUrl,
  async (url) => {
    const request = ++latestRequest
    src.value = ''
    hasError.value = false
    isLoading.value = !!url
    if (!url || !props.product) return

    try {
      const blob = await fetchProductBlob(baseUrl, props.product)
      if (request === latestRequest) src.value = URL.createObjectURL(blob)
    } catch (error) {
      console.error('Error loading product:', error)
      if (request === latestRequest) hasError.value = true
    } finally {
      if (request === latestRequest) isLoading.value = false
    }
  },
  { immediate: true },
)
</script>

<style scoped>
/* An image can be transparent */
img {
  background-color: white;
}

iframe {
  border: none;
}
</style>
