<template>
  <UiTooltip :text="t('reports.notCurrent')" toggleable>
    <template #activator="{ props: tooltipProps }">
      <UiIconButton
        v-bind="tooltipProps"
        icon="mdi-history"
        :tooltip="false"
        :label="t('reports.notCurrent')"
        data-testid="report-not-current"
      />
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
/** The mark of a report that is not the current one */
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'

const { t } = useI18n()
</script>
