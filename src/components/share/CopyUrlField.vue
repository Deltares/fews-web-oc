<template>
  <UiTextField
    :model-value="url"
    readonly
    :disabled="!url && !loading"
    aria-label="URL"
    class="tw:font-mono"
    @focus="selectUrl"
  >
    <template #suffix>
      <CopyUrlButton :url="url" :disabled="!url && !loading" :loading />
    </template>
  </UiTextField>
</template>

<script setup lang="ts">
import UiTextField from '@/components/ui/field/UiTextField.vue'
import CopyUrlButton from './CopyUrlButton.vue'

interface Props {
  url: string
  /** The URL comes in a moment: the focus stays here */
  loading?: boolean
}
defineProps<Props>()

function selectUrl(event: FocusEvent) {
  ;(event.target as HTMLInputElement).select()
}
</script>
