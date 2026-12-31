<template>
  <div class="tw:flex tw:items-end tw:gap-1">
    <UiSelect
      v-model="selectedCollectionName"
      class="tw:w-52"
      :items="collections.map(({ name }) => ({ value: name, label: name }))"
      :label="t('analysis.collection.label')"
    />
    <UiIconButton
      icon="mdi-plus"
      :label="t('analysis.collection.new')"
      @click="dialog = true"
    />
    <UiIconButton
      icon="mdi-delete"
      :label="deleteLabel"
      :disabled="!selectedCollectionName"
      @click="deleting = true"
    />
  </div>
  <DeleteDialog
    v-model:open="deleting"
    :title="t('analysis.collection.delete')"
    @confirm="confirmDelete"
  >
    {{
      t('analysis.collection.deleteConfirmation', {
        name: selectedCollectionName,
      })
    }}
  </DeleteDialog>
  <UiDialog
    v-model:open="dialog"
    :title="t('analysis.collection.addTitle')"
    max-width="400px"
  >
    <UiTextField
      v-model="newCollectionName"
      autofocus
      :label="t('analysis.collection.name')"
      @keyup.enter="addCollection"
    />
    <template #actions>
      <UiButton @click="dialog = false">{{ t('common.cancel') }}</UiButton>
      <UiButton :disabled="!canAddName" variant="tonal" @click="addCollection"
        >{{ t('analysis.collection.add') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import DeleteDialog from '@/components/general/DeleteDialog.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { createCollection } from '@/lib/analysis/collection'
import type { Collection } from '@/lib/analysis/types'
import { DataAnalysisDisplayElement } from '@deltares/fews-pi-requests'
import { computed, ref } from 'vue'

interface Props {
  config: DataAnalysisDisplayElement
}
const props = defineProps<Props>()
const { t } = useI18n()

const collections = defineModel<Collection[]>('collections', { required: true })
const selectedCollectionName = defineModel<string>('selectedCollectionName')
const deleting = ref(false)
const dialog = ref(false)
const newCollectionName = ref('')

const deleteLabel = computed(() =>
  selectedCollectionName.value
    ? t('analysis.collection.deleteNamed', {
        name: selectedCollectionName.value,
      })
    : t('analysis.collection.delete'),
)

const canAddName = computed(() => {
  const name = newCollectionName.value.trim()
  return !!name && !collections.value.some((c) => c.name === name)
})

function addCollection(): void {
  const name = newCollectionName.value.trim()
  if (canAddName.value) {
    const newItem = createCollection(name, props.config)
    collections.value = [...collections.value, newItem]
    selectedCollectionName.value = newItem.name
  }
  newCollectionName.value = ''
  dialog.value = false
}

function confirmDelete() {
  const collectionName = selectedCollectionName.value
  const index = collections.value.findIndex((c) => c.name === collectionName)
  if (index === -1) return

  const updatedCollections = collections.value.filter(
    (c) => c.name !== collectionName,
  )

  if (updatedCollections.length === 0) {
    const newCollection = createCollection('Default', props.config)
    updatedCollections.push(newCollection)
  }

  collections.value = updatedCollections
  selectedCollectionName.value = updatedCollections[0].name
}
</script>
