<template>
  <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-3 tw:py-2">
    <span role="status">{{ text }}</span>
    <UiButton v-if="retry" size="sm" variant="outlined" @click="emit('retry')">
      {{ t('thresholds.retry') }}
    </UiButton>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'

defineProps<{ text: string; retry?: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>
