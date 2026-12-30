<template>
  <DefineContent>
    <div class="tw:flex tw:flex-col tw:py-1" data-name="user-settings-menu">
      <template v-for="setting in store.listFavorite" :key="setting.id">
        <UserSettingsOneOfMultiple
          v-if="setting.type === 'oneOfMultiple'"
          :setting="setting"
          :model-value="setting.value"
          @update:model-value="updateModelValue({ ...setting, value: $event })"
        />
        <UserSettingsBoolean
          v-else-if="setting.type === 'boolean'"
          :setting="setting"
          :model-value="setting.value"
          @update:model-value="updateModelValue({ ...setting, value: $event })"
        />
      </template>
      <template v-if="configuratorMode.isAllowed">
        <UiDivider v-if="store.listFavorite.length" class="tw:my-1" />
        <div
          class="tw:flex tw:items-center tw:min-h-(--ui-item-height) tw:px-(--ui-control-px)"
        >
          <UiSwitch
            :model-value="configuratorMode.isEnabled"
            :label="t('configurator.mode')"
            data-test-id="configurator-mode-switch"
            @update:model-value="configuratorMode.setEnabled(!!$event)"
          />
        </div>
      </template>
      <UiDivider
        v-if="store.listFavorite.length || configuratorMode.isAllowed"
        class="tw:my-1"
      />
      <UiButton
        variant="text"
        class="tw:mx-1 tw:justify-start"
        @click="openAllSettings"
      >
        {{ t('userSettings.allSettings') }} ...
      </UiButton>
    </div>
  </DefineContent>
  <UiDialog
    v-if="noActivator"
    v-model:open="menu"
    :title="t('userSettings.settings')"
    :fullscreen="false"
    max-width="24rem"
  >
    <div class="tw:-mx-4 tw:-my-3"><ReuseContent /></div>
  </UiDialog>
  <UiPopover
    v-else
    v-model:open="menu"
    :label="t('userSettings.settings')"
    align="end"
  >
    <template #activator="{ props: triggerProps }">
      <UiIconButton
        v-bind="triggerProps"
        icon="mdi-cog-outline"
        :label="t('userSettings.openSettings')"
      />
    </template>
    <div class="tw:-m-3 tw:w-72 tw:max-w-[calc(100vw-32px)]">
      <ReuseContent />
    </div>
  </UiPopover>
  <UserSettingsDialog v-model="dialog" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import { UiDialog } from '@/components/ui/dialog'
import { UiPopover } from '@/components/ui/popover'
import UserSettingsOneOfMultiple from './UserSettingsOneOfMultiple.vue'
import UserSettingsBoolean from './UserSettingsBoolean.vue'
import { UserSettingsItem, useUserSettingsStore } from '@/stores/userSettings'
import UserSettingsDialog from './UserSettingsDialog.vue'
import { useI18n } from 'vue-i18n'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'

const { t } = useI18n()

const store = useUserSettingsStore()
const configuratorMode = useConfiguratorModeStore()
defineProps<{
  /** On small screens: no button, the app bar menu opens the settings */
  noActivator?: boolean
}>()
const menu = defineModel<boolean>('open', { default: false })
const [DefineContent, ReuseContent] = createReusableTemplate()
const dialog = ref(false)

function updateModelValue(setting: UserSettingsItem) {
  store.add(setting)
}

function openAllSettings() {
  menu.value = false
  dialog.value = true
}
</script>
