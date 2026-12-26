<template>
  <!-- A negative count is not a number of locations -->
  <UiBadge
    v-if="count"
    inline
    color="info"
    :content="count > 0 ? count : '–'"
    :label="
      count > 0
        ? t('thresholds.locationsWithCrossings', count)
        : t('thresholds.countNotAvailable')
    "
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiBadge from '@/components/ui/badge/UiBadge.vue'

defineProps<{ count?: number }>()
const { t } = useI18n()
</script>
