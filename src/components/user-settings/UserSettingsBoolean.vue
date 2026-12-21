<template>
  <div
    data-name="user-settings-boolean"
    class="tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-h-(--ui-item-height) tw:px-(--ui-control-px)"
  >
    <UiSwitch
      v-model="modelValue"
      :label="settingLabel"
      :disabled="isDisabled"
      class="tw:min-w-0 tw:flex-1"
    />
    <ConfiguratorOnlySettingIndicator v-if="isConfiguratorOnly" />
    <slot name="append" />
  </div>
</template>

<script lang="ts" setup>
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import ConfiguratorOnlySettingIndicator from './ConfiguratorOnlySettingIndicator.vue'
import { type UserSettingsItemBoolean } from '@/stores/userSettings'
import { useUserSettingTranslation } from '@/services/useUserSettingTranslation'
import { computed } from 'vue'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'

interface Props {
  setting: UserSettingsItemBoolean
  inline?: boolean
}
const props = defineProps<Props>()

const modelValue = defineModel<boolean>({ required: true })

const { label } = useUserSettingTranslation()
const configuratorMode = useConfiguratorModeStore()
const settingLabel = computed(() => label(props.setting))
const isDisabled = computed(
  () => props.setting.disabled && !configuratorMode.isEnabled,
)
const isConfiguratorOnly = computed(
  () => props.setting.disabled && configuratorMode.isEnabled,
)
</script>
