<template>
  <section
    ref="productArea"
    :aria-label="t('products.product')"
    tabindex="-1"
    class="tw:flex tw:flex-1 tw:flex-col tw:min-w-0 tw:h-full tw:relative tw:focus-visible:outline-solid tw:focus-visible:outline-(length:--ui-ring-width) tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-(--ui-ring)"
  >
    <EditReport
      v-if="isEditing"
      :modelValue="htmlContent"
      :saving="isSaving"
      @save="onSave"
      @close="onClose"
    />
    <template v-else>
      <UiToolbar class="tw:flex-wrap" :class="wrappingBarClasses">
        <slot name="toolbar-start" />
        <template v-if="viewMode === 'html' && editPermissions">
          <UiButton
            prepend-icon="mdi-pencil"
            variant="filled"
            :disabled="!product"
            :loading="isSaving"
            @click="isEditing = !isEditing"
          >
            {{ t('products.edit') }}
          </UiButton>
          <UiMenu>
            <MenuTrigger>
              <template #render="{ props: triggerProps }">
                <UiIconButton
                  size="bar"
                  v-bind="triggerProps"
                  :loading="actionIsActive"
                  icon="mdi-dots-horizontal"
                  :label="t('products.actions')"
                />
              </template>
            </MenuTrigger>
            <UiMenuContent>
              <UiMenuItem
                v-if="product"
                @select="
                  openEmailClient(
                    `${product.attributes.name}: ${product.timeZero}`,
                    htmlContent,
                  )
                "
              >
                <UiIcon name="mdi-email" />{{ t('products.openInEmail') }}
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
        <OriginalPaperButton
          v-if="isDimmable && src && !hasError"
          :compact="mobile"
        />
        <UiToolbarItems :label="t('products.downloads')">
          <UiIconButton
            icon="mdi-download"
            :disabled="!product"
            @click="downloadProduct()"
            :label="t('download.download')"
          />
        </UiToolbarItems>
        <slot name="toolbar-end" />
      </UiToolbar>
      <iframe
        v-if="viewMode === 'iframe' || viewMode === 'pdf'"
        :src="src"
        :title="t('products.documentViewer')"
        class="pdf-iframe tw:min-h-0 tw:w-full tw:flex-1"
        :class="paperClass"
        @load="(restoreFrameStyles($event), onPaperLoad($event))"
      ></iframe>
      <div
        v-else
        class="products-browser-view__canvas tw:relative tw:min-h-0 tw:w-full tw:flex-1 tw:overflow-y-auto"
      >
        <ReportViewState
          v-if="hasError"
          state="report-error"
          @retry="retry()"
        />
        <img
          v-else-if="viewMode === 'img'"
          :src="src"
          :alt="product?.attributes.name ?? t('products.product')"
          :class="paperClass"
          @load="onPaperLoad"
        />
        <ReactiveIframe
          v-else-if="viewMode === 'html'"
          :src="src"
          class="products-browser-view__item"
          @dimmable="isDimmable = $event"
        ></ReactiveIframe>
        <slot v-else name="placeholder" :isLoading="isLoading" />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import UiToolbarItems from '@/components/ui/toolbar/UiToolbarItems.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { MenuTrigger } from '@ui-sdk/vue/menu'
import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { wrappingBarClasses } from '@/components/ui/button/variants'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import { restoreFrameStyles } from '@/lib/css/blockedStyles'
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import { getFileExtension, getViewMode } from '@/lib/products'
import { configManager } from '@/services/application-config'
import OriginalPaperButton from '@/components/general/OriginalPaperButton.vue'
import EditReport from '@/components/reports/EditReport.vue'
import ReportViewState from '@/components/reports/ReportViewState.vue'
import DOMPurify from 'dompurify'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import {
  fetchProductBlob,
  getContentType,
  postProduct,
} from '@/lib/products/requests'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDocumentPaper } from '@/services/useDocumentPaper'
import { useReportActions } from '@/services/useReportActions'
import { clickDownloadUrl } from '@/lib/download'
import { isLocalProduct } from '@/lib/products/local'
import { useAlertsStore } from '@/stores/alerts'
import { useI18n } from 'vue-i18n'

interface Props {
  product?: ProductMetaDataType
  /** The key the user asked for: another one closes the editor */
  productKey?: string
  editPermissions?: boolean
  /** Reads the list of products again, after saving */
  refresh: () => Promise<void>
  /** Adds the saved version to the list, also when that cannot be refreshed */
  addSaved: (relativePathMetaDataFile: string) => void
}

const {
  product,
  productKey,
  editPermissions = false,
  refresh,
  addSaved,
} = defineProps<Props>()
const emit = defineEmits<{
  /** The product in the view was saved: show the saved version */
  saved: [relativePathMetaDataFile: string]
}>()
defineSlots<{
  'toolbar-start'?: () => unknown
  'toolbar-end'?: () => unknown
  /** Shown while there is no product in the view */
  placeholder?: (props: { isLoading: boolean }) => unknown
}>()

const src = ref('')
const viewMode = ref('')
const htmlContent = ref('')
const isEditing = ref(false)
const isLoading = ref(false)
const hasError = ref(false)
const productArea = useTemplateRef<HTMLElement>('productArea')

const { mobile } = useBreakpoints()
const isDimmable = ref(false)
const { paperClass, onPaperLoad } = useDocumentPaper({
  src: () => src.value,
  onDimmable: (value) => (isDimmable.value = value),
})

const { t } = useI18n()
const alertsStore = useAlertsStore()
const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { logDisplay, actionIsActive, openEmailClient, runDisseminateAction } =
  useReportActions()

// Only the answer of the last request counts
let latestRequest = 0

// The product in the view or the editor. A refresh of the list can replace or
// drop the selected product: while editing, that waits until the editor closes.
const shownProduct = shallowRef<ProductMetaDataType>()

/** The products that are being saved, by key */
const savingKeys = ref(new Set<string>())
const isSaving = computed(
  () => !!shownProduct.value && savingKeys.value.has(shownProduct.value.key),
)

watch(
  [() => productKey, () => product, isEditing],
  ([key, product], [prevKey]) => {
    if (key !== prevKey) {
      isEditing.value = false
    } else if (isEditing.value) {
      // Also an answer that is under way must not replace the edited text
      latestRequest++
      isLoading.value = false
      return
    }
    if (product === shownProduct.value) return

    // Nothing to view, edit or send until the new product is there
    if (product?.key !== shownProduct.value?.key) clearContent()
    shownProduct.value = product
    void loadProduct()
  },
  { immediate: true },
)

function clearContent() {
  src.value = ''
  viewMode.value = ''
  htmlContent.value = ''
}

function focus() {
  productArea.value?.focus()
}
defineExpose({ focus })

function retry() {
  // The button goes away, and the focus with it
  focus()
  void loadProduct()
}

async function loadProduct() {
  const request = ++latestRequest
  hasError.value = false
  isLoading.value = false
  const product = shownProduct.value

  if (isLocalProduct(product)) {
    const fileName =
      product?.relativePathProducts[0].split('/').pop() ?? 'unknown'
    const content = product?.relativePathProducts[1] ?? ''
    const file = product?.relativePathProducts[2] ?? ''

    if (content) {
      showHtml(content)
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

  isLoading.value = true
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
  } finally {
    if (request === latestRequest) isLoading.value = false
  }
}

/** Shows a text that this browser saved */
function showHtml(html: string) {
  const blob = new Blob([html], { type: getContentType(html) })
  src.value = URL.createObjectURL(blob)
  viewMode.value = 'html'
  htmlContent.value = sanitizeHtmlContent(html)
}

function sanitizeHtmlContent(content: string) {
  return DOMPurify.sanitize(content, { USE_PROFILES: { html: true } })
}

function downloadProduct() {
  if (!src.value) return
  if (!product) return

  const { attributes, relativePathProducts } = product
  const extension = getFileExtension(relativePathProducts[0])
  const fileName = extension
    ? `${attributes.name}.${extension}`
    : attributes.name
  clickDownloadUrl(src.value, fileName)
}

async function onSave(html: string) {
  const piUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const archiveUrl = `${piUrl}rest/fewspiservice/v1/archive/`
  const metaData = shownProduct.value
  if (!metaData) {
    console.error('No product selected for saving')
    return
  }
  const fileName =
    metaData.relativePathProducts[0].split('/').pop() ?? 'unknown'
  const { key } = metaData
  savingKeys.value.add(key)
  let savedPath: string
  try {
    const saved = await postProduct(
      archiveUrl,
      metaData.areaId,
      metaData.sourceId,
      metaData.timeZero,
      html,
      fileName,
      metaData.attributes,
    )
    savedPath = saved.relativePathMetaDataFile
  } catch (error) {
    console.error('Error saving report:', error)
    savingKeys.value.delete(key)
    const isInEditor = isEditing.value && shownProduct.value?.key === key
    showError(
      isInEditor
        ? t('reports.saveFailed')
        : t('reports.saveFailedOf', {
            name: metaData.attributes.name,
            time: formatDisplayDateOrText(metaData.timeZero, 'dateTime'),
          }),
    )
    return
  }
  addSaved(savedPath)

  try {
    await refresh()
  } catch (error) {
    console.error('Error loading the saved report:', error)
    showError(t('reports.savedNotRefreshed'))
  }
  savingKeys.value.delete(key)
  // Not the editor of another product that was opened in the meantime
  if (shownProduct.value?.key === key) isEditing.value = false
  // Not when the user went to another product
  if ((productKey ?? shownProduct.value?.key) !== key) return
  // First the editor goes, which asks about unsaved text on a new address
  await nextTick()
  emit('saved', savedPath)
}

function showError(message: string) {
  alertsStore.addAlert({ type: 'error', message })
}

function onClose() {
  isEditing.value = false
}

// A save that is under way can still fail after the user left
onBeforeUnmount(onClose)
</script>

<style scoped>
.products-browser-view__canvas {
  background-color: color-mix(
    in srgb,
    var(--ui-contrast) 12%,
    var(--ui-surface)
  );
  padding: 20px;
}

.products-browser-view__item {
  width: 1060px;
  margin: 0 auto;
  background-color: white;
}

img {
  box-sizing: border-box;
  /* An image can be transparent */
  background-color: white;
  margin: auto;
  box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.3);
  position: absolute;
  object-fit: contain;
  max-width: calc(100% - 40px);
  max-height: calc(100% - 40px);
}

.pdf-iframe {
  border: none;
  box-sizing: border-box;
  background-color: white;
  box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.3);
}
</style>
