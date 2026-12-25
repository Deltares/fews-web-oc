<template>
  <!-- A dialog opens in its place in the page. There it cannot be seen or used
       when that part of the page is hidden, while it blocks the rest. -->
  <Teleport to="body">
    <UiDialog
      v-model:open="modelValue"
      :persistent="persistent"
      :closable="false"
      :max-width="420"
      ><template #title>
        {{ title ? title : t('common.confirmAction') }}
      </template>

      <p>
        {{ message ? message : t('common.areYouSure') }}
      </p>

      <template #actions>
        <UiButton variant="filled" @click="onConfirm">
          {{ confirmText ? confirmText : t('common.leave') }}
        </UiButton>

        <UiButton variant="text" @click="onCancel">
          {{ cancelText ? cancelText : t('common.cancel') }}
        </UiButton>
      </template></UiDialog
    ></Teleport
  >
</template>

<script setup lang="ts">
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()

interface Props {
  title?: string
  message?: string
  confirmText?: string
  cancelText?: string
  persistent?: boolean
}

interface Emits {
  confirm: []
  cancel: []
}

const {
  title,
  message,
  confirmText,
  cancelText,
  persistent = true,
} = defineProps<Props>()

const emit = defineEmits<Emits>()

const modelValue = defineModel<boolean>()

function onConfirm(): void {
  emit('confirm')
  modelValue.value = false
}

function onCancel(): void {
  emit('cancel')
  modelValue.value = false
}
</script>
