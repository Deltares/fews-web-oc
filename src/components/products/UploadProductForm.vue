<template>
  <tr>
    <td colspan="100" class="tw:py-2">
      <UiForm
        @submit="$event.valid && onSave()"
        class="tw:flex tw:flex-col tw:gap-4"
      >
        <template v-if="type === 'upload'">
          <UiFileInput
            :model-value="file ? [file] : []"
            @update:model-value="file = $event[0]"
            :label="t('products.form.uploadFile')"
            validate-on="submit"
            :rules="[(v) => v.length > 0 || t('products.form.fileRequired')]"
            accept=".html,.pdf,.png,.jpg,.jpeg,.gif"
            class="tw:cursor-pointer"
          />
          <UiTextField
            v-model="name"
            :label="t('products.form.productName')"
            :rules="[(v) => !!v || t('products.form.nameRequired')]"
          />
          <UiTextField
            v-model="author"
            :label="t('products.form.author')"
            :rules="[(v) => !!v || t('products.form.authorRequired')]"
          />
        </template>
        <UiSelect
          v-if="type === 'new'"
          v-model="templateIndex"
          :items="
            (compose ?? []).map(({ template }, index) => ({
              value: String(index),
              label: template.name ?? String(index + 1),
            }))
          "
          :label="t('products.form.template')"
          :rules="[(v) => !!v || t('products.form.templateRequired')]"
        />
        <div class="tw:flex tw:gap-2">
          <UiSpacer />
          <UiButton variant="filled" size="sm" @click="emit('close')">{{
            t('common.cancel')
          }}</UiButton>
          <UiButton
            variant="filled"
            size="sm"
            :loading="isSaving"
            type="submit"
            >{{
              t(type === 'upload' ? 'products.upload' : 'products.create')
            }}</UiButton
          >
        </div>
      </UiForm>
    </td>
  </tr>
</template>

<script setup lang="ts">
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiForm from '@/components/ui/field/UiForm.vue'
import UiFileInput from '@/components/ui/field/UiFileInput.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import type { ArchiveProduct, DocumentCompose } from '@/lib/products'
import {
  fetchLatestArchiveProduct,
  fetchProduct,
  postFileProduct,
  postProduct,
} from '@/lib/products/requests'
import { IntervalItem } from '@/lib/TimeControl/interval'
import { configManager } from '@/services/application-config'
import { hashObject } from '@/services/useProducts'
import { useAlertsStore } from '@/stores/alerts'
import { DateTime } from 'luxon'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  type: 'new' | 'upload'
  name?: string
  author?: string
  areaId?: string
  sourceId?: string
  compose?: DocumentCompose[]
  viewPeriod: IntervalItem
}

const props = defineProps<Props>()

interface Emits {
  (e: 'saved'): void
  (e: 'close'): void
}
const emit = defineEmits<Emits>()

const { t } = useI18n()
const alertsStore = useAlertsStore()

const file = ref<File>()

const name = ref(props.name ?? '')
const author = ref(props.author ?? '')
const templateIndex = ref(props.compose?.length ? '0' : null)
const isSaving = ref(false)

watch(file, (newFile) => {
  if (newFile && !name.value) {
    name.value = newFile.name.replace(/\.[^/.]+$/, '')
  }
})

async function onSave() {
  isSaving.value = true
  try {
    switch (props.type) {
      case 'upload':
        await uploadProduct(
          name.value,
          author.value,
          props.areaId,
          props.sourceId,
          file.value,
        )
        break
      case 'new': {
        const compose =
          templateIndex.value === null
            ? undefined
            : props.compose?.[Number(templateIndex.value)]
        await createNewProduct(
          compose?.archiveProduct.name ?? '',
          author.value,
          compose?.archiveProduct,
          compose?.template,
          props.viewPeriod,
        )
        break
      }
    }
  } catch (error) {
    console.error('Error saving product:', error)
    alertsStore.addAlert({
      type: 'error',
      message:
        props.type === 'new'
          ? t('products.createFailed')
          : t('products.uploadFailed'),
    })
    // The form stays, to try again
    return
  } finally {
    isSaving.value = false
  }

  emit('saved')
  emit('close')
}

const piUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const archiveUrl = `${piUrl}rest/fewspiservice/v1/archive/`

async function uploadProduct(
  name: string,
  author: string,
  areaId: string | undefined,
  sourceId: string | undefined,
  file: File | undefined,
) {
  if (!file) throw new Error('No file selected for upload')
  if (!areaId) throw new Error('No areaId provided for upload')
  if (!sourceId) throw new Error('No sourceId provided for upload')

  const formInput = {
    name,
    author,
  }
  const productId = hashObject(formInput)
  const attributes = {
    ...formInput,
    productId,
  }

  // oxlint-disable-next-line weboc/no-computer-clock -- question to the FEWS team
  const timeZero = DateTime.now().toUTC().startOf('second').toISO({
    suppressMilliseconds: true,
  })

  await postFileProduct(
    archiveUrl,
    areaId,
    sourceId,
    timeZero,
    file,
    attributes,
  )
}

async function createNewProduct(
  name: string,
  author: string,
  archiveProduct: ArchiveProduct | undefined,
  template: ArchiveProduct | undefined,
  viewPeriod: IntervalItem,
) {
  if (!template) {
    console.error('No template selected for new product')
    return
  }

  if (!archiveProduct) {
    console.error('No archive product provided for new product')
    return
  }

  if (!archiveProduct.areaId) {
    console.error('No areaId in archive product for new product')
    return
  }

  if (!archiveProduct.sourceId) {
    console.error('No sourceId in archive product for new product')
    return
  }

  const templateMetaData = await fetchLatestArchiveProduct(
    piUrl,
    template,
    viewPeriod,
  )

  if (!templateMetaData) {
    throw new Error('No template metadata found for new product')
  }

  const htmlContent = await fetchProduct(piUrl, templateMetaData)

  const productId = archiveProduct.id

  const archiveProductAttributes: Record<string, string> = {}
  archiveProduct.attributes?.forEach((attr) => {
    if (attr.key && attr.value) {
      archiveProductAttributes[attr.key] = attr.value
    }
  })

  const attributesForProvidedValues = {
    ...(author && { author }),
    ...(name && { name }),
    ...(productId && { productId }),
  }

  const attributes = {
    ...attributesForProvidedValues,
    ...archiveProductAttributes,
  }

  const fileName =
    templateMetaData.relativePathProducts[0].split('/').pop() ?? 'unknown'

  // oxlint-disable-next-line weboc/no-computer-clock -- question to the FEWS team
  const timeZero = DateTime.now().toUTC().startOf('second').toISO({
    suppressMilliseconds: true,
  })

  await postProduct(
    archiveUrl,
    archiveProduct.areaId,
    archiveProduct.sourceId,
    archiveProduct.timeZero ?? timeZero,
    htmlContent,
    fileName,
    attributes,
  )
}
</script>
