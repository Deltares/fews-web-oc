<template>
  <span
    class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1 tw:font-semibold tw:text-on-surface"
    :title="t('workflow.nonCurrent')"
    data-testid="run-line-warning"
  >
    <UiIcon name="mdi-alert-outline" color="warning" size="sm" />
    <!-- The icon alone in a very narrow window; the text stays for readers -->
    <span class="tw:@max-sm:sr-only">{{ t('workflow.nonCurrent') }}</span>
  </span>
</template>

<script setup lang="ts">
/** Says in the run line that a run in the list of runs is not current. */
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'

const { t } = useI18n()
</script>
