<template>
  <UiFooter border>
    <UiIcon
      v-if="failed"
      name="mdi-alert-outline"
      color="warning"
      size="sm"
      class="tw:shrink-0"
    />
    <span
      :role="failed ? 'alert' : undefined"
      class="tw:truncate"
      :class="failed ? 'tw:font-semibold' : 'tw:text-muted'"
      :title="status"
    >
      {{ status }}
    </span>
    <UiIconButton
      class="tw:ms-auto"
      size="bar"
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
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiFooter from '@/components/ui/layout/UiFooter.vue'
import { toHumanReadableDateTime } from '@/lib/date'

const props = defineProps<{
  timestamp: number | null
  loading: boolean
  label?: string
  /** The last refresh failed; what is shown is of the time in `timestamp` */
  failed?: boolean
}>()
const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()
const status = computed(() => {
  const lastUpdated = t('sidePanel.lastUpdated', {
    time: toHumanReadableDateTime(props.timestamp),
  })
  if (!props.failed) return lastUpdated
  const failed = t('sidePanel.refreshFailed')
  // Without a time there was no update to tell of
  return props.timestamp === null ? failed : `${failed} · ${lastUpdated}`
})
</script>
