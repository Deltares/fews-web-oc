<template>
  <div class="tw:flex tw:items-center tw:gap-1">
    <UiSelect
      v-model="selectedCollectionName"
      class="tw:w-52"
      :items="collections.map(({ name }) => ({ value: name, label: name }))"
      label="Collection"
    />
    <UiIconButton
      icon="mdi-plus"
      label="New Collection"
      @click="dialog = true"
    />
    <UiIconButton
      icon="mdi-delete"
      :label="deleteLabel"
      :disabled="!selectedCollectionName"
      @click="deleting = true"
    />
  </div>
  <UiDialog v-model:open="deleting" title="Delete Collection" max-width="400px">
    Are you sure you want to delete {{ selectedCollectionName }}?
    <template #actions>
      <UiButton @click="deleting = false">Cancel</UiButton>
      <UiButton
        variant="filled"
        :style="destructiveButtonStyle"
        @click="confirmDelete"
        >Delete</UiButton
      >
    </template>
  </UiDialog>
  <UiDialog v-model:open="dialog" title="Add New Collection" max-width="400px">
    <UiTextField
      v-model="newCollectionName"
      autofocus
      label="Collection Name"
      @keyup.enter="addCollection"
    />
    <template #actions>
      <UiButton @click="dialog = false">Cancel</UiButton>
      <UiButton :disabled="!canAddName" variant="tonal" @click="addCollection"
        >Add
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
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

const collections = defineModel<Collection[]>('collections', { required: true })
const selectedCollectionName = defineModel<string>('selectedCollectionName')
const deleting = ref(false)
const dialog = ref(false)
const newCollectionName = ref('')

const deleteLabel = computed(() =>
  selectedCollectionName.value
    ? `Delete Collection ${selectedCollectionName.value}`
    : 'Delete Collection',
)

// Destructive confirmation: the filled variant in the error colors.
const destructiveButtonStyle = {
  '--ui-button-filled-bg': 'var(--ui-error)',
  '--ui-button-filled-text': 'var(--ui-on-error)',
}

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
  deleting.value = false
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
