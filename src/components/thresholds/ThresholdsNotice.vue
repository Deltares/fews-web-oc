<template>
  <div
    ref="root"
    class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-3 tw:py-2"
  >
    <output>{{ text }}</output>
    <UiButton
      v-if="retry"
      size="sm"
      variant="outlined"
      :loading="busy"
      @click="emit('retry')"
    >
      {{ t('thresholds.retry') }}
    </UiButton>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'

defineProps<{ text: string; retry?: boolean; busy?: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()

// When the notice goes, as after a successful retry, the focus would be lost:
// it goes to the panel around it
const root = useTemplateRef('root')
onBeforeUnmount(() => {
  if (!root.value?.contains(document.activeElement)) return
  root.value.parentElement?.closest<HTMLElement>('[tabindex="-1"]')?.focus()
})
</script>
