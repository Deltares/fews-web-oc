<template>
  <div class="products-browser tw:flex tw:h-full tw:flex-col">
    <UiToolbar>
      <UiTextField
        v-model="search"
        placeholder="Search"
        aria-label="Search products"
        class="tw:flex-1"
        append-icon="mdi-magnify"
      />
      <UiSelect
        v-model="fileType"
        aria-label="Filter"
        placeholder="Filter"
        :items="[
          { label: 'PDF', value: 'pdf' },
          { label: 'Images', value: 'img' },
          { label: 'HTML Documents', value: 'html' },
        ]"
        clearable
      />
      <UiSelect
        v-model="groupByKey"
        aria-label="Group by"
        placeholder="Group by"
        :items="filteredColumns.map((c) => ({ value: c.key, label: c.title }))"
        clearable
      />
      <UiPopover label="View columns">
        <template #activator="{ props }">
          <UiIconButton
            v-bind="props"
            icon="mdi-dots-vertical"
            label="View columns"
          />
        </template>
        <UiCheckbox
          v-for="column in availableColumns"
          :key="column.key"
          :label="column.title"
          :model-value="selectedColumns.includes(column.key)"
          @update:model-value="
            selectedColumns = $event
              ? [...selectedColumns, column.key]
              : selectedColumns.filter((key) => key !== column.key)
          "
        />
      </UiPopover>
    </UiToolbar>
    <UiProgressLinear v-if="loading" indeterminate />
    <div class="tw:flex-1 tw:overflow-auto">
      <table
        class="tw:w-full tw:border-collapse tw:text-sm"
        aria-label="Products"
      >
        <thead
          class="tw:sticky tw:top-0 tw:z-10 tw:bg-(--ui-table-header-bg) tw:text-(--ui-table-header-text)"
        >
          <tr>
            <th
              v-for="column in table.getAllLeafColumns()"
              :key="column.id"
              class="tw:text-start tw:p-2"
              :aria-sort="
                column.getIsSorted()
                  ? column.getIsSorted() === 'desc'
                    ? 'descending'
                    : 'ascending'
                  : undefined
              "
            >
              <button
                v-if="column.id !== 'actions'"
                type="button"
                class="products-browser-sort-button"
                @click="column.toggleSorting()"
              >
                {{ column.columnDef.header
                }}<UiIcon
                  v-if="column.getIsSorted()"
                  :name="
                    column.getIsSorted() === 'desc'
                      ? 'mdi-arrow-down'
                      : 'mdi-arrow-up'
                  "
                />
              </button>
              <span v-else class="tw:sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <slot name="prepend" :headers="[headers]" />
          <tr v-if="!groups.length && !loading">
            <td :colspan="headers.length">No rows</td>
          </tr>
          <template v-for="[name, rows] in groups" :key="name">
            <tr v-if="groupBy.key">
              <td :colspan="headers.length">
                <UiButton
                  :aria-expanded="expanded.has(name)"
                  :prepend-icon="
                    expanded.has(name)
                      ? 'mdi-chevron-down'
                      : 'mdi-chevron-right'
                  "
                  @click="
                    expanded.has(name)
                      ? expanded.delete(name)
                      : expanded.add(name)
                  "
                  >{{ groupBy.name }} {{ cell(rows[0], groupBy.key) }} ({{
                    rows.length
                  }})</UiButton
                >
              </td>
            </tr>
            <template v-if="!groupBy.key || expanded.has(name)">
              <tr
                v-for="item in rows"
                :key="item.key"
                :class="{ 'selected-row': selectedRows.includes(item.key) }"
                class="tw:cursor-pointer tw:hover:bg-(--ui-table-hover-bg)"
                tabindex="0"
                @keydown.enter.self="onClick(item)"
                @click="onClick(item)"
              >
                <td
                  v-for="column in headers"
                  :key="column.key"
                  class="tw:p-2 tw:border-b tw:border-solid tw:border-(--ui-table-row-border)"
                >
                  <div
                    v-if="column.key === 'actions'"
                    class="tw:flex tw:justify-end tw:items-center"
                  >
                    <UiIcon
                      v-if="isLocalProduct(item)"
                      name="mdi-cloud-sync-outline"
                      title="Syncing product to server"
                    />
                    <UiIconButton
                      v-if="item.attributes.name !== 'Create new'"
                      icon="mdi-delete"
                      label="Delete product"
                      size="sm"
                      @click.stop="askDeleteProduct(item)"
                      :loading="isDeletingProduct[item.key]"
                      :class="{ 'hover-opacity': !isDeletingProduct[item.key] }"
                    />
                    <UiIconButton
                      v-else
                      icon="mdi-plus"
                      label="Create new product"
                      @click.stop="onNewProduct(template ?? item)"
                    />
                  </div>
                  <template v-else>{{ cell(item, column.key) }}</template>
                </td>
              </tr>
            </template>
          </template>
        </tbody>
      </table>
    </div>
    <slot name="footer" />
    <DeleteDialog
      v-model:open="isDeleteDialogOpen"
      :title="t('products.deleteProduct')"
      @confirm="productToDelete && onDeleteProduct(productToDelete)"
    >
      <span class="tw:wrap-anywhere">{{
        t('products.deleteConfirmation', { name: productToDeleteName })
      }}</span>
    </DeleteDialog>
  </div>
</template>
<script setup lang="ts">
import { useTable } from '@tanstack/vue-table'
import { get } from 'lodash-es'
import { sortableTableFeatures } from '@/components/ui/table/features'
import DeleteDialog from '@/components/general/DeleteDialog.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiProgressLinear from '@/components/ui/progress/UiProgressLinear.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, watch, watchEffect } from 'vue'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import {
  deleteProduct,
  fetchProduct,
  postProduct,
} from '@/lib/products/requests'
import { configManager } from '@/services/application-config'
import { useCurrentUser } from '@/services/useCurrentUser'
import { useAlertsStore } from '@/stores/alerts'
import { getFileExtension, getViewMode } from '@/lib/products/utils'
import { isLocalProduct } from '@/lib/products/local'

interface AttributeHeader {
  attribute: string
  title: string
}

interface PropertyHeader {
  property: string
  title: string
}

export interface ProductBrowserTableConfig {
  preview: boolean | string
  type: 'table' | 'list'
  headers: (AttributeHeader | PropertyHeader)[]
}

function isPropertyHeader(
  header: PropertyHeader | AttributeHeader,
): header is PropertyHeader {
  return (header as PropertyHeader).property !== undefined
}

interface Props {
  products: ProductMetaDataType[]
  template?: ProductMetaDataType
  config: ProductBrowserTableConfig
  productKey?: string
  loading?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits(['refresh'])

const router = useRouter()
const { t } = useI18n()
const alertsStore = useAlertsStore()

// Search and filtering state
const search = ref('')
const groupByKey = ref<string | null>(null)
const selectedColumns = ref<string[]>([])
const selectedRows = ref<string[]>([])
const fileType = ref<string>('')

const groupBy = computed(() => {
  return {
    key: groupByKey.value ?? '',
    name: groupName(groupByKey.value ?? ''),
  }
})
function groupName(key: string) {
  const column = availableColumns.value.find((col) => {
    return col.key === key
  })
  return column?.title || key
}

watchEffect(() => {
  if (props.productKey) {
    selectedRows.value = [props.productKey]
  }
})

const availableColumns = ref<
  { key: string; title: string; align?: 'start' | 'center' | 'end' }[]
>([])

watch(
  () => props.config?.headers,
  (newHeaders) => {
    if (!newHeaders) {
      availableColumns.value = []
      return
    }
    const result = newHeaders.map((header) => ({
      key: isPropertyHeader(header)
        ? header.property
        : `attributes.${header.attribute}`,
      title: header.title,
    }))
    availableColumns.value = result
    selectedColumns.value = result.map((column) => column.key)
  },
  { immediate: true },
)

const filteredColumns = computed(() => {
  return availableColumns.value.filter((column) => {
    return selectedColumns.value.includes(column.key)
  })
})

const headers = computed(() => {
  return [
    ...filteredColumns.value.filter((column) => {
      return column.key !== groupBy.value.key
    }),
    {
      key: 'actions',
      title: '',
    } as const,
  ]
})

const items = computed(() => {
  // The dates stay as the server gave them, to sort on and to send back
  const results: ProductMetaDataType[] = [...props.products]
  if (fileType.value) {
    return results.filter((product) => {
      const viewMode =
        getViewMode(getFileExtension(product.relativePathProducts[0])) ??
        'unknown'
      return fileType.value === viewMode
    })
  }
  return results
})

const expanded = ref(new Set<string>())
watch(groupByKey, () => expanded.value.clear())
const dateKeys = new Set(['timeZero', 'dataSetCreationTime'])
function value(item: ProductMetaDataType, key: string) {
  return String(get(item, key) ?? '')
}
/** The text of a cell, as shown and searched. */
function cell(item: ProductMetaDataType, key: string) {
  const text = value(item, key)
  return dateKeys.has(key)
    ? formatDisplayDateOrText(text, 'dateTimeSeconds')
    : text
}
const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
})
const matchingProducts = computed(() => {
  const query = search.value.toLowerCase()
  return items.value.filter(
    (item) =>
      !query ||
      filteredColumns.value.some((column) =>
        cell(item, column.key).toLowerCase().includes(query),
      ),
  )
})
// Render the rows here so group headings and the upload form can span all columns.
const table = useTable<typeof sortableTableFeatures, ProductMetaDataType>({
  features: sortableTableFeatures,
  data: matchingProducts,
  getRowId: (item) => item.key,
  sortDescFirst: false,
  columns: computed(() =>
    headers.value.map((column) => ({
      id: column.key,
      header: column.title,
      accessorFn: (item: ProductMetaDataType) => value(item, column.key),
      enableSorting: column.key !== 'actions',
    })),
  ),
})
const groups = computed(() => {
  const grouped = new Map<string, ProductMetaDataType[]>()
  for (const { original: item } of table.getRowModel().rows) {
    const key = groupBy.value.key ? value(item, groupBy.value.key) : ''
    const group = grouped.get(key)
    if (group) group.push(item)
    else grouped.set(key, [item])
  }
  return [...grouped].sort(([a], [b]) => collator.compare(a, b))
})

const isDeletingProduct = ref<Record<string, boolean>>({})

const isDeleteDialogOpen = ref(false)
const productToDelete = ref<ProductMetaDataType>()
const productToDeleteName = computed(
  () =>
    productToDelete.value?.attributes.name ||
    productToDelete.value?.relativePathProducts[0]?.split('/').pop() ||
    '',
)

function askDeleteProduct(product: ProductMetaDataType) {
  productToDelete.value = product
  isDeleteDialogOpen.value = true
}

async function onDeleteProduct(product: ProductMetaDataType) {
  isDeletingProduct.value[product.key] = true
  try {
    const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
    await deleteProduct(baseUrl, product)
  } catch (error) {
    console.error(error)
  } finally {
    const index = items.value.findIndex((p) => p.key === product.key)
    const previousItem = items.value[index - 1]
    emit('refresh')
    if (index > 0) {
      router.replace({
        name: 'TopologyDocumentDisplay',
        params: {
          productKey: previousItem.key,
        },
      })
    }
    delete isDeletingProduct.value[product.key]
  }
}

function onClick(item: ProductMetaDataType) {
  selectedRows.value = [item.key]
  router.push({
    name: 'TopologyDocumentDisplay',
    params: {
      productKey: item.key,
    },
  })
}

const { preferredUsername } = useCurrentUser()

async function onNewProduct(item: ProductMetaDataType) {
  const piUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const archiveUrl = `${piUrl}rest/fewspiservice/v1/archive/`
  const fileName = item.relativePathProducts[0].split('/').pop() ?? 'unknown'
  item.attributes.productId = item.attributes.productId.replace(
    /^template_/,
    '',
  )
  item.attributes.author = preferredUsername.value

  try {
    // Throws on an answer that is not the template, as an error page
    const htmlContent = await fetchProduct(piUrl, item)
    await postProduct(
      archiveUrl,
      item.areaId,
      item.sourceId,
      item.timeZero,
      htmlContent,
      fileName,
      item.attributes,
    )
  } catch (error) {
    console.error('Error creating new product:', error)
    alertsStore.addAlert({
      type: 'error',
      message: t('products.createFailed'),
    })
  }
  emit('refresh')
}
</script>

<style scoped>
.products-browser-sort-button {
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.selected-row {
  background-color: color-mix(in srgb, var(--ui-on-surface) 12%, transparent);
}

.selected-row > td {
  border-bottom: thin solid transparent;
}

/* Only hidden until hover where there is hover; always shown on touch */
@media (hover: hover) {
  .hover-opacity:not(:focus-visible) {
    opacity: 0;
    transition: opacity 0.2s ease-in-out;
  }

  tr:hover .hover-opacity {
    opacity: 1;
  }
}
</style>
