<template>
  <UiTooltip :text="label" type="label" side="top">
    <template #activator="{ props: tooltipProps }">
      <span
        v-bind="tooltipProps"
        role="img"
        tabindex="0"
        class="tw:inline-flex tw:shrink-0"
        data-test-id="disabled-user-setting-indicator"
      >
        <UiIcon name="mdi-eye-off-outline" color="warning" />
      </span>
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
