<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <EditReport v-if="isEditing" v-model="htmlContent" @save="onSave" />
    <div
      v-if="!isEditing"
      class="tw:flex tw:flex-1 tw:min-h-0 tw:flex-col tw:relative"
    >
      <UiToolbar>
        <UiButton
          v-if="viewMode === 'html' && editorEnabled"
          prepend-icon="mdi-pencil"
          variant="filled"
          @click="isEditing = !isEditing"
          >edit</UiButton
        >
        <UiMenu>
          <UiMenuTrigger aria-label="Report actions" :disabled="actionIsActive">
            <UiIcon name="mdi-dots-horizontal" />
          </UiMenuTrigger>
          <UiMenuContent>
            <UiMenuItem
              v-if="viewMode === 'html'"
              @select="
                openEmailClient(
                  `${selectedProduct.attributes.name}: ${selectedProduct.timeZero}`,
                  htmlContent,
                )
              "
            >
              <UiIcon name="mdi-email" />Open in Email Client...</UiMenuItem
            >
            <UiMenuItem
              v-for="action in logDisplay?.logDissemination
                ?.disseminationActions"
              :key="action.id"
              @select="runDisseminateAction(htmlContent, action)"
            >
              <UiIcon v-if="action.iconId" :name="action.iconId" />{{
                action.description
              }}</UiMenuItem
            >
          </UiMenuContent>
        </UiMenu>
        <UiSpacer />
        <UiMenu>
          <UiMenuTrigger
            >{{
              formatDisplayDateOrText(selectedProduct?.timeZero, 'dateTime')
            }}
            · Version {{ selectedProduct?.version
            }}<UiIcon name="mdi-chevron-down" />
          </UiMenuTrigger>
          <UiMenuContent>
            <UiMenuItem
              v-for="(item, index) in filteredProducts"
              :key="item.key"
              @select="selected = index"
              >{{ formatDisplayDateOrText(item.timeZero, 'dateTime') }} ·
              Version {{ item.version }}</UiMenuItem
            >
          </UiMenuContent>
        </UiMenu>
      </UiToolbar>
      <iframe
        v-if="viewMode === 'iframe'"
        :src="src"
        title="Document Viewer"
        class="pdf-iframe"
        @load="restoreFrameStyles"
      >
      </iframe>
      <div
        v-else
        class="products-browser-view__canvas tw:overflow-y-auto tw:w-full"
      >
        <img
          v-if="viewMode === 'img'"
          :src="src"
          :alt="selectedProduct?.attributes.name ?? 'Report'"
        />
        <ReactiveIframe
          v-else-if="viewMode === 'html'"
          :src="src"
          class="products-browser-view__item"
        >
        </ReactiveIframe>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  UiMenu,
  UiMenuTrigger,
  UiMenuContent,
  UiMenuItem,
} from '@/components/ui/menu'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { getProductURL } from '@/components/products/productTools'
import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { IntervalItem, periodToIntervalItem } from '@/lib/TimeControl/interval'
import { useProducts } from '@/services/useProducts'
import {
  LogDisplayDisseminationAction,
  LogDisplayLogsActionRequest,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { computed, ref, toValue, watchEffect } from 'vue'
import { type ReportDisplay } from '@/lib/products/documentDisplay'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import { configManager } from '@/services/application-config'
import EditReport from '@/components/reports/EditReport.vue'
import DOMPurify from 'dompurify'
import { postProduct } from '@/lib/products/requests'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { type ViewMode } from '@/lib/products'
import { convert } from 'html-to-text'
import { useLogDisplay } from '@/services/useLogDisplay'

const LOG_DISPLAY_ID = 'email_reports'

interface Props {
  config?: ReportDisplay
  showAllVersions?: boolean
}

const { showAllVersions = false, config } = defineProps<Props>()
const viewPeriod = ref<IntervalItem>({})
const editorEnabled = ref(false) // Example flag to enable editor mode
const isEditing = ref(false) // Example flag to toggle editing mode
const htmlContent = ref('') // Placeholder for HTML content
const actionIsActive = ref(false) // Flag to indicate if a dissemination action is active

const archiveProductConfig = computed(() => {
  return []
})

const filteredProducts = computed(() => {
  if (showAllVersions) {
    return products.value.toReversed()
  }
  const latestMap = new Map<string, ProductMetaDataType>()
  for (const product of products.value) {
    const existing = latestMap.get(product.timeZero)
    if (!existing || product.version > existing.version) {
      latestMap.set(product.timeZero, product)
    }
  }
  return Array.from(latestMap.values()).toReversed()
})

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { products, refresh } = useProducts(
  baseUrl,
  viewPeriod,
  archiveProductConfig,
)
const { logDisplay } = useLogDisplay(() => LOG_DISPLAY_ID)

const viewMode = ref('html') // or 'iframe', 'img'
const selected = ref(0) // Example timeZero
const selectedProduct = computed(() => {
  return filteredProducts.value[selected.value]
})
const src = ref('')

watchEffect(() => {
  const documentDisplay = toValue(config)
  if (documentDisplay?.relativeViewPeriod) {
    viewPeriod.value = periodToIntervalItem(documentDisplay.relativeViewPeriod)
    editorEnabled.value = documentDisplay.editPermissions ?? false
  }
})

watchEffect(async () => {
  if (!filteredProducts.value || filteredProducts.value.length === 0) {
    console.warn('No products available for the selected filter.')
    src.value = ''
    selected.value = 0
    return
  }

  const productMetaData = filteredProducts.value[selected.value]

  const url = getProductURL(baseUrl, productMetaData)
  // On purpose the plain frame for every type, without the edit button: this
  // view cannot show a PDF, edit safely or close the editor yet
  const currentViewMode = 'iframe' as ViewMode
  const urlFragments =
    currentViewMode === 'pdf' ? '#view=FitH&zoom=page-width' : ''

  const transformRequest = createTransformRequestFn()
  const request = await transformRequest(new Request(url, {}))
  const response = await fetch(request)

  if (currentViewMode === 'html') {
    const clone = response.clone()
    htmlContent.value = DOMPurify.sanitize(await clone.text(), {
      USE_PROFILES: { html: true },
    })
  } else {
    htmlContent.value = ''
  }

  const urlObject = URL.createObjectURL(await response.blob())

  viewMode.value = currentViewMode
  src.value = urlObject + urlFragments
})

async function onSave() {
  const piUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const archiveUrl = `${piUrl}rest/fewspiservice/v1/archive/`
  const metaData = selectedProduct.value
  const fileName =
    metaData.relativePathProducts[0].split('/').pop() ?? 'unknown'
  try {
    await postProduct(
      archiveUrl,
      metaData.areaId,
      metaData.sourceId,
      metaData.timeZero,
      htmlContent.value,
      fileName,
      metaData.attributes,
    )
    await refresh()
  } catch (error) {
    console.error('Error saving report:', error)
    return
  } finally {
    isEditing.value = false
  }
}

function openEmailClient(subject: string, content: string) {
  const textContent = convert(content, {
    wordwrap: 130,
    selectors: [
      { selector: 'img', format: 'skip' }, // Skip images
      { selector: 'iframe', format: 'skip' }, // Skip iframes
    ],
  })
  const mailtoLink = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textContent)}`
  globalThis.location.href = mailtoLink
}

async function runDisseminateAction(
  htmlContent: string,
  action: LogDisplayDisseminationAction,
) {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const textContent = convert(htmlContent, {
    wordwrap: 130,
    selectors: [
      { selector: 'img', format: 'skip' }, // Skip images
      { selector: 'iframe', format: 'skip' }, // Skip iframes
    ],
  })

  const request: LogDisplayLogsActionRequest = {
    logDisplayId: LOG_DISPLAY_ID,
    actionId: action.id,
    logMessage: textContent,
    logLevel: 'INFO',
  }

  try {
    actionIsActive.value = true
    await provider.postLogDisplaysAction(request)
  } catch (error) {
    console.error('Error occurred while executing runDisseminateAction:', error)
  } finally {
    actionIsActive.value = false
  }
}
</script>

<style scoped>
.products-browser-view__canvas {
  flex: 1;
  min-height: 0;
  background-color: #e0e0e0;
}

.products-browser-view__item {
  width: 1060px;
  margin: 20px auto;
  background-color: white;
}
</style>
