<template>
  <v-dialog
    v-model="dialog"
    :fullscreen="mobile"
    hide-overlay
    :max-width="mobile ? undefined : '600'"
    :transition="mobile ? 'dialog-bottom-transition' : undefined"
  >
    <v-card class="d-flex flex-column">
      <v-toolbar :title="t('userSettings.settings')" density="compact">
        <v-btn
          size="small"
          icon
          @click="dialog = false"
          aria-label="Close User Settings"
        >
          <UiIcon name="mdi-close" size="1.25em" />
        </v-btn>
      </v-toolbar>
      <v-card-text class="flex-grow-1 overflow-y-auto">
        <UserSettings />
      </v-card-text>
      <v-divider />
      <v-card-actions>
        <v-btn
          variant="text"
          prepend-icon="mdi-restore"
          @click="store.restoreDefaults()"
        >
          {{ t('userSettings.restoreDefaults') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UserSettings from './UserSettings.vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useI18n } from 'vue-i18n'
import { useUserSettingsStore } from '@/stores/userSettings'

const { t } = useI18n()
const store = useUserSettingsStore()

const { mobile } = useBreakpoints()
const dialog = defineModel<boolean>({ default: false })
</script>
