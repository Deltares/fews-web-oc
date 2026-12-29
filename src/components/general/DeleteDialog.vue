<template>
  <UiDialog
    v-model:open="open"
    :title="title"
    :closable="false"
    :fullscreen="false"
    max-width="400px"
  >
    <slot />
    <template #actions>
      <UiButton @click="open = false">{{ t('common.cancel') }}</UiButton>
      <UiButton
        variant="filled"
        :style="destructiveButtonStyle"
        @click="confirm"
        >{{ t('common.delete') }}</UiButton
      >
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
/**
 * Asks before something is deleted. The slot says what will be deleted.
 * Cancel is first, so it has the focus when the dialog opens.
 */
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import { destructiveButtonStyle } from './destructiveButtonStyle'

defineProps<{ title: string }>()

const emit = defineEmits<{ confirm: [] }>()

const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()

function confirm() {
  open.value = false
  emit('confirm')
}
</script>
