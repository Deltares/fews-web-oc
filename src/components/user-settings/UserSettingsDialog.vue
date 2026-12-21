<template>
  <UiDialog
    v-model:open="dialog"
    :title="t('userSettings.settings')"
    :max-width="600"
  >
    <div class="tw:-mx-4" data-name="user-settings-dialog-content">
      <UserSettings />
    </div>
    <template #actions>
      <UiButton
        variant="text"
        prepend-icon="mdi-restore"
        class="tw:me-auto"
        @click="store.restoreDefaults()"
      >
        {{ t('userSettings.restoreDefaults') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiDialog } from '@/components/ui/dialog'
import UserSettings from './UserSettings.vue'
import { useI18n } from 'vue-i18n'
import { useUserSettingsStore } from '@/stores/userSettings'

const { t } = useI18n()
const store = useUserSettingsStore()

const dialog = defineModel<boolean>({ default: false })
</script>
