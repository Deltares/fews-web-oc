<template>
  <div class="products-browser position-relative h-100 d-flex flex-column">
    <v-toolbar density="compact">
      <v-text-field
        v-model="search"
        variant="outlined"
        density="compact"
        rounded=""
        placeholder="Search"
        hide-details
        class="px-4"
        append-inner-icon="mdi-magnify"
      ></v-text-field>
      <v-btn
        :prepend-icon="
          fileType ? 'mdi-filter-variant-remove' : 'mdi-filter-variant-plus'
        "
      >
        <v-menu activator="parent">
          <v-list density="compact">
            <v-list-subheader>Filter</v-list-subheader>
            <v-item-group>
              <v-list-item
                prepend-icon="mdi-file-pdf-box"
                @click="filterByType('pdf')"
                :active="fileType === 'pdf'"
              >
                PDF
                <template v-slot:append v-if="fileType === 'pdf'">
                  <UiIcon name="mdi-check" size="1.5em" color="primary" />
                </template>
              </v-list-item>
              <v-list-item
                prepend-icon="mdi-file-image"
                @click="filterByType('img')"
                :active="fileType === 'img'"
              >
                Images
                <template v-slot:append v-if="fileType === 'img'">
                  <UiIcon name="mdi-check" size="1.5em" color="primary" />
                </template>
              </v-list-item>
              <v-list-item
                prepend-icon="mdi-file-document"
                @click="filterByType('html')"
                :active="fileType === 'html'"
              >
                HTML Documents
                <template v-slot:append v-if="fileType === 'html'">
                  <UiIcon name="mdi-check" size="1.5em" color="primary" />
                </template>
              </v-list-item>
            </v-item-group>
          </v-list>
        </v-menu>
      </v-btn>
      <v-btn prepend-icon="mdi-sort">
        <v-menu activator="parent" :close-on-content-click="false">
          <v-list v-model:selected="groupByKey" density="compact">
            <v-list-subheader>Group by</v-list-subheader>
            <v-list-item
              v-for="column in filteredColumns"
              :value="column.key"
              :key="column.key"
            >
              {{ column.title }}
              <template v-slot:prepend="{ isSelected, select }">
                <v-list-item-action start>
                  <v-checkbox-btn
                    :model-value="isSelected"
                    @update:model-value="select"
                    true-icon="mdi-check"
                    false-icon=""
                  ></v-checkbox-btn>
                </v-list-item-action>
              </template>
            </v-list-item>
          </v-list>
        </v-menu>
      </v-btn>
    </v-toolbar>
    <div class="d-flex flex-column flex-1-1 w-100">
      <v-data-table
        v-model="selectedRows"
        :items="items"
        :headers="headers"
        :expanded="[]"
        :items-per-page="-1"
        item-value="key"
        hover
        :group-by="[groupBy]"
        :search="search"
        hide-default-footer
        :row-props="
          (data) => ({
            class: selectedRows.includes(data.item.key)
              ? 'selected-row'
              : 'unselected-row',
          })
        "
        class="d-flex flex-1-1"
        density="compact"
        :loading="loading"
        fixed-header
        height="400"
        @click:row="onClick"
      >
        <template
          v-slot:headers="{ columns, isSorted, getSortIcon, toggleSort }"
        >
          <tr>
            <template v-for="(column, index) in columns" :key="index">
              <th v-if="index === 0" scope="col"></th>
              <th v-else-if="column.key === 'actions'" scope="col">
                <v-btn icon size="small" variant="plain">
                  <UiIcon name="mdi-dots-vertical" size="1.5em" />
                  <v-menu
                    activator="parent"
                    :close-on-content-click="false"
                    location="bottom end"
                  >
                    <v-list
                      v-model:selected="selectedColumns"
                      select-strategy="independent"
                      density="compact"
                    >
                      <v-list-subheader>View columns</v-list-subheader>
                      <v-list-item
                        v-for="column in availableColumns"
                        :key="column.key"
                        :value="column.key"
                      >
                        {{ column.title }}
                        <template v-slot:prepend="{ isSelected, select }">
                          <v-list-item-action start>
                            <v-checkbox-btn
                              :model-value="isSelected"
                              @update:modelValue="select"
                            ></v-checkbox-btn>
                          </v-list-item-action>
                        </template>
                      </v-list-item>
                    </v-list>
                  </v-menu>
                </v-btn>
              </th>
              <th v-else scope="col">
                <div class="d-flex align-center">
                  <button
                    type="button"
                    class="products-browser-sort-button me-2"
                    @click="toggleSort(column)"
                    v-text="column.title"
                  ></button>

                  <v-icon
                    v-if="isSorted(column)"
                    :icon="getSortIcon(column)"
                    color="medium-emphasis"
                  ></v-icon>
                </div>
              </th>
            </template>
          </tr>
        </template>
        <template
          v-slot:group-header="{ item, columns, toggleGroup, isGroupOpen }"
        >
          <tr>
            <td :colspan="columns.length">
              <v-list-item density="compact" class="px-0">
                <v-list-item-subtitle>
                  {{ groupBy.name }}
                  <span> {{ item.value }} </span>
                  <v-chip class="ms-4" size="small">{{
                    item.items.length
                  }}</v-chip>
                </v-list-item-subtitle>
                <template v-slot:prepend>
                  <v-btn
                    :icon="isGroupOpen(item) ? '$expand' : '$next'"
                    color="medium-emphasis"
                    density="comfortable"
                    @click="toggleGroup(item)"
                  ></v-btn>
                </template>
              </v-list-item>
            </td>
          </tr>
        </template>
        <template v-slot:item.actions="{ item }">
          <div class="d-flex align-center justify-end">
            <UiIcon
              v-if="isLocalProduct(item)"
              name="mdi-cloud-sync-outline"
              size="1.5em"
              class="text-medium-emphasis"
              v-tooltip:top="'Syncing product to server'"
            />
            <v-btn
              v-if="item.attributes.name !== 'Create new'"
              icon="mdi-delete"
              size="small"
              variant="text"
              @click.stop="onDeleteProduct(item)"
              :loading="isDeletingProduct[item.key]"
              aria-label="Delete product"
              :class="{ 'hover-opacity': !isDeletingProduct[item.key] }"
            ></v-btn>
            <v-btn
              v-else
              icon="mdi-plus"
              size="small"
              variant="text"
              @click="onNewProduct(template ?? item)"
              :title="'Create new product'"
            ></v-btn>
          </div>
        </template>
        <template v-slot:body.prepend="props">
          <slot name="prepend" v-bind="props"></slot>
        </template>
      </v-data-table>
    </div>
    <div>
      <slot name="footer"> </slot>
    </div>
  </div>
</template>
<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, watch, watchEffect } from 'vue'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import { useRouter } from 'vue-router'
import { toHumanReadableDateTime } from '@/lib/date'
import { deleteProduct, postProduct } from '@/lib/products/requests'
import { configManager } from '@/services/application-config'
import { getProductURL } from './productTools'
import { useCurrentUser } from '@/services/useCurrentUser'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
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

// Search and filtering state
const search = ref('')
const groupByKey = ref([''])
const groupByOrder = ref<[boolean | 'asc' | 'desc']>(['asc'])
const selectedColumns = ref<string[]>([])
const selectedRows = ref<string[]>([])
const fileType = ref<string>('')
// Function to filter products by type - toggle if already selected
const filterByType = (type: string) => {
  fileType.value = fileType.value === type ? '' : type
}

const groupBy = computed(() => {
  return {
    key: groupByKey.value[0],
    order: groupByOrder.value[0],
    name: groupName(groupByKey.value[0]),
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
      align: 'end',
      sortable: false,
      width: '0px',
    } as const,
  ]
})

const items = computed(() => {
  const results: ProductMetaDataType[] = []
  results.push(
    ...props.products.map((product) => ({
      ...product,
      timeZero: toHumanReadableDateTime(product.timeZero),
      dataSetCreationTime: toHumanReadableDateTime(product.dataSetCreationTime),
    })),
  )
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

const isDeletingProduct = ref<Record<string, boolean>>({})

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

function onClick(
  _event: PointerEvent,
  entry: {
    item: ProductMetaDataType
  },
) {
  selectedRows.value = [entry.item.key]
  router.push({
    name: 'TopologyDocumentDisplay',
    params: {
      productKey: entry.item.key,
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

  const transformRequest = createTransformRequestFn()
  const request = await transformRequest(
    new Request(getProductURL(piUrl, item), {}),
  )
  const htmlContent = await (await fetch(request)).text()
  try {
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
  }
  emit('refresh')
}
</script>

<style scoped>
.refresh-container {
  height: 28px;
}

.products-browser-sort-button {
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

:deep(.selected-row) {
  background-color: rgb(var(--v-theme-on-surface), var(--v-activated-opacity));
}

:deep(.selected-row > td) {
  border-bottom: thin solid transparent;
}

/* Only hidden until hover where there is hover; always shown on touch */
@media (hover: hover) {
  .hover-opacity:not(:focus-visible) {
    opacity: 0;
    transition: opacity 0.2s ease-in-out;
  }

  :deep(.v-data-table__tr:hover) .hover-opacity {
    opacity: 1;
  }
}
</style>
