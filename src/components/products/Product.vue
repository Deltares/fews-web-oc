<template>
  <div
    v-if="isLoading"
    class="tw:h-full tw:w-full tw:flex tw:justify-center tw:items-center"
  >
    <UiProgressCircular indeterminate color="primary" />
  </div>
  <template v-else>
    <img
      v-if="viewMode === 'img'"
      :src="src"
      :alt="props.product?.attributes.name ?? 'Product'"
    />
    <template v-if="['html', 'pdf', 'iframe'].includes(viewMode)">
      <iframe :src="src" title="Document Viewer" @load="restoreFrameStyles" />
    </template>
  </template>
</template>

<script setup lang="ts">
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { configManager } from '@/services/application-config'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { computed, ref, watch } from 'vue'
import { getProductURL } from '@/components/products/productTools'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { getFileExtension, getViewMode } from '@/lib/products'

interface Props {
  product: ProductMetaDataType | undefined
}
const props = defineProps<Props>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const productUrl = computed(() => getProductURL(baseUrl, props.product))
const viewMode = computed(() =>
  getViewMode(getFileExtension(props.product?.relativePathProducts[0])),
)

const isLoading = ref(true)
const src = ref('')
watch(
  productUrl,
  async (newUrl) => {
    isLoading.value = true
    src.value = await getUrl(newUrl)
    isLoading.value = false
  },
  { immediate: true },
)

async function getUrl(url: string) {
  const transformRequest = createTransformRequestFn()
  const request = await transformRequest(new Request(url, {}))
  const response = await fetch(request)
  const blob = await response.blob()
  return URL.createObjectURL(blob)
}
</script>

<style scoped>
iframe {
  border: none;
}
</style>
