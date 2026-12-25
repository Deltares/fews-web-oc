<template>
  <span class="tw:flex tw:items-center tw:gap-x-1">
    {{ text }}
    <span
      v-if="warning"
      class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1 tw:font-semibold tw:text-on-surface"
      :title="t('workflow.nonCurrent')"
      :data-testid="probe ? undefined : 'run-line-warning'"
    >
      <UiIcon name="mdi-alert-outline" color="warning" size="sm" />
      <!-- Without room the icon alone; the text stays for readers -->
      <span :class="warningText ? '' : 'tw:sr-only'">
        {{ t('workflow.nonCurrent') }}
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
/**
 * What the button to the list of runs shows: "+2 runs", and a warning when
 * a run in the list is not current.
 */
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'

defineProps<{
  text: string
  warning: boolean
  /** The text of the warning next to its icon */
  warningText: boolean
  /** The copy for measuring: nothing that tests look for */
  probe?: boolean
}>()

const { t } = useI18n()
</script>
