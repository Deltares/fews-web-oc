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
      label="Products"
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
            Last updated: {{ toHumanReadableDateTime(lastUpdated) }}
            <template #append>
              <UiIconButton
                icon="mdi-refresh"
                :loading="isLoading"
                @click="refresh()"
                label="Refresh"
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
                {{ canUpload ? 'Upload' : 'New' }}
              </UiButton>
            </td>
          </tr>
        </template>
      </ProductsBrowserTable>
    </UiNavigationDrawer>
    <section
      ref="productArea"
      aria-label="Product"
      tabindex="-1"
      class="tw:flex-1 tw:min-w-0 tw:h-full tw:relative tw:focus-visible:outline-solid tw:focus-visible:outline-(length:--ui-ring-width) tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-(--ui-ring)"
    >
      <EditReport
        v-if="isEditing"
        v-model="htmlContent"
        @save="onSave"
        @close="onClose"
      />
      <template v-else>
        <UiToolbar>
          <UiIconButton
            :icon="drawer ? 'mdi-menu-open' : 'mdi-menu-close'"
            label="Toggle products"
            @click="drawer = !drawer"
          />
          <template v-if="viewMode === 'html' && editPermissions">
            <UiButton
              prepend-icon="mdi-pencil"
              variant="filled"
              :disabled="!selectedProduct"
              @click="isEditing = !isEditing"
            >
              edit
            </UiButton>
            <UiMenu>
              <MenuTrigger>
                <template #render="{ props: triggerProps }">
                  <UiIconButton
                    size="sm"
                    v-bind="triggerProps"
                    :loading="actionIsActive"
                    icon="mdi-dots-horizontal"
                    label="Product actions"
                  />
                </template>
              </MenuTrigger>
              <UiMenuContent>
                <UiMenuItem
                  v-if="selectedProduct"
                  @select="
                    openEmailClient(
                      `${selectedProduct.attributes.name}: ${selectedProduct.timeZero}`,
                      htmlContent,
                    )
                  "
                >
                  <UiIcon name="mdi-email" />Open in Email Client...
                </UiMenuItem>
                <UiMenuItem
                  v-for="action in logDisplay?.logDissemination
                    ?.disseminationActions"
                  :key="action.id"
                  @select="runDisseminateAction(htmlContent, action)"
                >
                  <UiIcon v-if="action.iconId" :name="action.iconId" />
                  {{ action.description }}
                </UiMenuItem>
              </UiMenuContent>
            </UiMenu>
          </template>
          <UiSpacer />
          <UiToolbarItems label="Product downloads">
            <UiIconButton
              icon="mdi-download"
              :disabled="!selectedProduct"
              @click="downloadProduct()"
              label="Download"
            />
          </UiToolbarItems>
        </UiToolbar>
        <iframe
          v-if="viewMode === 'iframe' || viewMode === 'pdf'"
          :src="src"
          title="Document Viewer"
          class="pdf-iframe"
          @load="restoreFrameStyles"
        ></iframe>
        <div
          v-else
          class="products-browser-view__canvas tw:overflow-y-auto tw:w-full"
        >
          <ReportViewState
            v-if="hasError"
            state="report-error"
            @retry="retry()"
          />
          <img
            v-else-if="viewMode === 'img'"
            :src="src"
            :alt="selectedProduct?.attributes.name ?? 'Product'"
          />
          <ReactiveIframe
            v-else-if="viewMode === 'html'"
            :src="src"
            class="products-browser-view__item"
          ></ReactiveIframe>
        </div>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import UiToolbarItems from '@/components/ui/toolbar/UiToolbarItems.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { MenuTrigger } from '@ui-sdk/vue/menu'
import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiNavigationDrawer } from '@/components/ui/drawer'
import {
  computed,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import ProductsBrowserTable, {
  type ProductBrowserTableConfig,
} from '@/components/products/ProductsBrowserTable.vue'
import UploadProductForm from '@/components/products/UploadProductForm.vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  DocumentRelativeViewPeriod,
  type LogDisplayDisseminationAction,
  type LogDisplayLogsActionRequest,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { useProducts } from '@/services/useProducts'
import type {
  ArchiveProduct,
  ArchiveProductSet,
  DocumentCompose,
} from '@/lib/products/documentDisplay'
import { toHumanReadableDateTime } from '@/lib/date'
import { getFileExtension, getViewMode } from '@/lib/products'
import {
  type IntervalItem,
  periodToIntervalItem,
} from '@/lib/TimeControl/interval'
import { configManager } from '@/services/application-config'
import EditReport from '@/components/reports/EditReport.vue'
import ReportViewState from '@/components/reports/ReportViewState.vue'
import DOMPurify from 'dompurify'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { useCurrentUser } from '@/services/useCurrentUser'
import {
  fetchProductBlob,
  getContentType,
  postProduct,
} from '@/lib/products/requests'
import { useLogDisplay } from '@/services/useLogDisplay'
import { useBreakpoints } from '@/services/useBreakpoints'
import { convert } from 'html-to-text'
import { clickDownloadUrl } from '@/lib/download'
import { useRoute, useRouter } from 'vue-router'
import { isLocalProduct } from '@/lib/products/local'

const { lgAndDown } = useBreakpoints()
const LOG_DISPLAY_ID = 'email_reports'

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
const src = ref('')
const viewMode = ref('')
const hasError = ref(false)
const productArea = useTemplateRef<HTMLElement>('productArea')

const selectedProduct = computed(() =>
  filteredProducts.value.find((p) => p.key === productKey),
)

const route = useRoute()
const router = useRouter()
const viewPeriod = ref<IntervalItem>({})
const htmlContent = ref('')
const isEditing = ref(false)
const drawer = ref(!lgAndDown.value)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const actionIsActive = ref(false) // Flag to indicate if a dissemination action is active
const { logDisplay } = useLogDisplay(() => LOG_DISPLAY_ID)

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

const { products, refresh, lastUpdated, isLoading } = useProducts(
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
    if (!existing || product.version > existing.version) {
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
    })
  },
)

// Only the answer of the last request counts
let latestRequest = 0

// The product in the view or the editor. A refresh of the list can replace or
// drop the selected product: while editing, that waits until the editor closes.
const shownProduct = shallowRef<ProductMetaDataType>()

watch(
  [() => productKey, selectedProduct, isEditing],
  ([key, product], [prevKey]) => {
    if (key !== prevKey) {
      isEditing.value = false
    } else if (isEditing.value) {
      // Also an answer that is under way must not replace the edited text
      latestRequest++
      return
    }
    if (product === shownProduct.value) return

    // Nothing to view, edit or send until the new product is there
    if (product?.key !== shownProduct.value?.key) clearContent()
    shownProduct.value = product
    void loadProduct()
  },
)

function clearContent() {
  src.value = ''
  viewMode.value = ''
  htmlContent.value = ''
}

function retry() {
  // The button goes away, and the focus with it
  productArea.value?.focus()
  void loadProduct()
}

async function loadProduct() {
  const request = ++latestRequest
  hasError.value = false
  const product = shownProduct.value

  if (isLocalProduct(product)) {
    const fileName =
      product?.relativePathProducts[0].split('/').pop() ?? 'unknown'
    const content = product?.relativePathProducts[1] ?? ''
    const file = product?.relativePathProducts[2] ?? ''

    if (content) {
      const file = new File([String(content)], fileName, {
        type: getContentType(content),
      })
      src.value = URL.createObjectURL(file)
      viewMode.value = 'html'
      htmlContent.value = sanitizeHtmlContent(content)
      return
    }

    if (file) {
      src.value = file
      viewMode.value = getViewMode(getFileExtension(fileName))
      htmlContent.value = ''
      return
    }

    return
  }

  if (!product?.relativePathProducts[0]) {
    clearContent()
    return
  }

  const currentViewMode = getViewMode(
    getFileExtension(product.relativePathProducts[0]),
  )
  const urlFragments =
    currentViewMode === 'pdf' ? '#view=FitH&zoom=page-width' : ''

  try {
    const blob = await fetchProductBlob(baseUrl, product)
    const html =
      currentViewMode === 'html' ? sanitizeHtmlContent(await blob.text()) : ''
    if (request !== latestRequest) return

    htmlContent.value = html
    viewMode.value = currentViewMode
    src.value = URL.createObjectURL(blob) + urlFragments
  } catch (error) {
    console.error('Error loading product:', error)
    // After a failed refresh the content that is there stays
    if (request === latestRequest) hasError.value = !src.value
  }
}

function sanitizeHtmlContent(content: string) {
  return DOMPurify.sanitize(content, { USE_PROFILES: { html: true } })
}

function downloadProduct() {
  if (!src.value) return
  if (!selectedProduct.value) return

  const { attributes, relativePathProducts } = selectedProduct.value
  const extension = getFileExtension(relativePathProducts[0])
  const fileName = extension
    ? `${attributes.name}.${extension}`
    : attributes.name
  clickDownloadUrl(src.value, fileName)
}

async function onSave() {
  const piUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const archiveUrl = `${piUrl}rest/fewspiservice/v1/archive/`
  const metaData = shownProduct.value
  if (!metaData) {
    console.error('No product selected for saving')
    return
  }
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

function onClose() {
  isEditing.value = false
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
</script>

<style scoped>
.products-browser-view__canvas {
  position: absolute;
  top: 48px;
  bottom: 0;
  background-color: #e0e0e0;
  padding: 20px;
}

.products-browser-view__item {
  width: 1060px;
  margin: 0 auto;
  background-color: white;
}

img {
  box-sizing: border-box;
  margin: auto;
  box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.3);
  position: absolute;
  object-fit: contain;
  max-width: calc(100% - 40px);
  max-height: calc(100% - 40px);
}

.pdf-iframe {
  position: absolute;
  width: 100%;
  top: 48px;
  height: calc(100% - 48px);
  border: none;
  box-sizing: border-box;
  background-color: white;
  box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.3);
}
</style>
