<template>
  <!-- A button, so keyboard and touch users can open the tooltip that names it -->
  <UiTooltip :text="label" type="label" side="top" toggleable>
    <template #activator="{ props: tooltipProps }">
      <button
        v-bind="tooltipProps"
        type="button"
        class="tw:inline-flex tw:shrink-0 tw:cursor-default tw:rounded-sm tw:border-0 tw:bg-transparent tw:p-0"
        data-test-id="disabled-user-setting-indicator"
      >
        <UiIcon name="mdi-eye-off-outline" color="warning" />
      </button>
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
/** Marks a setting that is disabled for normal users but editable in configurator mode */
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiTooltip } from '@/components/ui/tooltip'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const label = computed(() => t('configurator.disabledSetting'))
</script>
