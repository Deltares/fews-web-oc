<template>
  <div
    data-name="user-settings-boolean"
    class="tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-h-(--ui-item-height) tw:px-(--ui-control-px)"
  >
    <UiSwitch
      v-model="modelValue"
      :label="settingLabel"
      :disabled="setting.disabled"
      class="tw:min-w-0 tw:flex-1"
    />
    <slot name="append" />
  </div>
</template>

<script lang="ts" setup>
import UiSwitch from '@/components/ui/field/UiSwitch.vue'
import { type UserSettingsItemBoolean } from '@/stores/userSettings'
import { useUserSettingTranslation } from '@/services/useUserSettingTranslation'
import { computed } from 'vue'

interface Props {
  setting: UserSettingsItemBoolean
  inline?: boolean
}
const props = defineProps<Props>()

const modelValue = defineModel<boolean>({ required: true })

const { label } = useUserSettingTranslation()
const settingLabel = computed(() => label(props.setting))
</script>
