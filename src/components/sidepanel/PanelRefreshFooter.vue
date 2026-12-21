<template>
  <UiFooter border>
    <span class="tw:truncate tw:text-muted" :title="status">{{ status }}</span>
    <UiIconButton
      class="tw:ms-auto"
      size="sm"
      tooltip
      icon="mdi-refresh"
      :label="label ?? t('sidePanel.refresh')"
      :loading="loading"
      @click="emit('refresh')"
    />
  </UiFooter>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiFooter from '@/components/ui/layout/UiFooter.vue'
import { toDisplayLocaleString } from '@/lib/date/timeZone'

const props = defineProps<{
  timestamp: number | null
  loading: boolean
  label?: string
}>()
const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()
const status = computed(() =>
  t('sidePanel.lastUpdated', {
    time:
      props.timestamp === null ? '—' : toDisplayLocaleString(props.timestamp),
  }),
)
</script>
