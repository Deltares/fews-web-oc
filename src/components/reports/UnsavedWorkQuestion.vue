<template>
  <ConfirmModal
    v-model="isOpen"
    :title="t('dynamicReport.discardTitle')"
    :message="t('dynamicReport.discardWarning')"
    :confirm-text="t('dynamicReport.discardChanges')"
    @confirm="confirm"
  />
</template>

<script setup lang="ts">
/** Asks before an action removes a report with edits. */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { discardUnsavedWork, hasUnsavedWork } from '@/services/useUnsavedWork'
import ConfirmModal from './ConfirmModal.vue'

const { t } = useI18n()
const isOpen = ref(false)
let confirm = () => {}

/** Run the action, after a question if these owners have unsaved work. */
function ask(owners: unknown[], action: () => void): void {
  if (!hasUnsavedWork(owners)) {
    action()
    return
  }
  confirm = () => {
    discardUnsavedWork(owners)
    action()
  }
  isOpen.value = true
}

defineExpose({ ask })
</script>
