<template>
  <div
    data-name="user-settings-one-of-multiple"
    class="tw:flex tw:items-end tw:gap-(--ui-control-gap) tw:min-h-(--ui-item-height) tw:px-(--ui-control-px) tw:py-1"
    :class="{ 'tw:opacity-50': isDisabled }"
  >
    <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1">
      <!-- In the dialog the select has its own label -->
      <span v-if="!inline" :id="labelId" :class="listSubtitleClasses">
        {{ settingLabel }}
      </span>
      <template v-if="isToggle">
        <UiToggleGroup
          v-model="value"
          mandatory
          :disabled="isDisabled"
          :aria-labelledby="labelId"
          class="tw:flex-wrap"
        >
          <!-- An icon is named by its tooltip, a short text is described by it -->
          <UiTooltip
            v-for="item of options"
            :key="item.value"
            :text="item.title"
            :type="item.icon ? 'label' : 'description'"
            side="top"
          >
            <template #activator="{ props: tooltipProps }">
              <UiToggle
                v-bind="tooltipProps"
                :value="item.value"
                :icon="item.icon"
                :label="item.title"
                :disabled="item.disabled"
              >
                <template v-if="!item.icon" #default>
                  {{ item.abbreviation ?? item.title }}
                </template>
              </UiToggle>
            </template>
          </UiTooltip>
        </UiToggleGroup>
      </template>
      <UiSelect
        v-else
        v-model="value"
        :items="selectItems"
        :label="inline ? settingLabel : undefined"
        :aria-label="settingLabel"
        :disabled="isDisabled"
        class="tw:w-full"
      />
    </div>
    <div
      v-if="isConfiguratorOnly"
      class="tw:flex tw:h-(--ui-control-height) tw:shrink-0 tw:items-center"
    >
      <ConfiguratorOnlySettingIndicator />
    </div>
    <slot name="append" />
  </div>
</template>

<script setup lang="ts">
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import { UiSelect, type UiSelectItem } from '@/components/ui/select'
import { UiTooltip } from '@/components/ui/tooltip'
import ConfiguratorOnlySettingIndicator from './ConfiguratorOnlySettingIndicator.vue'
import { useConfiguratorModeStore } from '@/stores/configuratorMode'
import { type UserSettingsItemOneOf } from '@/stores/userSettings'
import { useUserSettingTranslation } from '@/services/useUserSettingTranslation'
import { computed, useId } from 'vue'

interface Props {
  setting: UserSettingsItemOneOf
  /** Shows a select with a label, as in the settings dialog */
  inline?: boolean
}
const props = defineProps<Props>()

const modelValue = defineModel<string>({ required: true })

const { label, optionTitle } = useUserSettingTranslation()
const labelId = useId()
const configuratorMode = useConfiguratorModeStore()

const settingLabel = computed(() => label(props.setting))
const isDisabled = computed(
  () => props.setting.disabled && !configuratorMode.isEnabled,
)
const isConfiguratorOnly = computed(
  () => props.setting.disabled && configuratorMode.isEnabled,
)

const options = computed(() =>
  props.setting.items.map((item) => ({
    ...item,
    title: optionTitle(props.setting, item),
  })),
)

// Few options fit in a row of buttons, more go in a select
const isToggle = computed(() => !props.inline && props.setting.items.length < 4)

const selectItems = computed<UiSelectItem[]>(() =>
  options.value.map((item) => ({
    value: item.value,
    label: item.title,
    disabled: item.disabled,
    icon: item.icon,
    badge: item.icon ? undefined : item.abbreviation,
  })),
)

// Both controls also emit null or arrays, which a setting cannot hold
const value = computed({
  get: () => modelValue.value,
  set: (value: unknown) => {
    if (typeof value === 'string') modelValue.value = value
  },
})
</script>
