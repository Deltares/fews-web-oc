<template>
  <span
    class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1 tw:font-semibold tw:text-on-surface"
    :title="t('workflow.nonCurrent')"
    data-testid="run-line-warning"
  >
    <UiIcon name="mdi-alert-outline" color="warning" size="sm" />
    <!-- Without room the icon alone; the text stays for readers -->
    <span :class="text ? '' : 'tw:sr-only'">
      {{ t('workflow.nonCurrent') }}
    </span>
  </span>
</template>

<script setup lang="ts">
/** Says in the run line that a run in the list of runs is not current. */
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'

defineProps<{
  /** The text next to the icon */
  text: boolean
}>()

const { t } = useI18n()
</script>
