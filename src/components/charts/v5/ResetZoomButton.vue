<template>
  <UiButton
    variant="outlined"
    size="sm"
    prepend-icon="mdi-magnify"
    append-icon="mdi-close"
    :aria-label="name"
    :title="compact ? name : t('charts.resetZoom')"
  >
    <span
      data-fitted
      class="tw:whitespace-nowrap"
      :class="{ 'tw:sr-only': compact }"
    >
      {{ period ?? t('charts.resetZoom') }}
    </span>
  </UiButton>
</template>

<script setup lang="ts">
/** Shows the visible period and resets the zoom; without room only an icon */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'

const props = defineProps<{ period?: string; compact?: boolean }>()

const { t } = useI18n()

const name = computed(() =>
  props.period
    ? t('charts.resetZoomOfPeriod', { period: props.period })
    : t('charts.resetZoom'),
)
</script>
