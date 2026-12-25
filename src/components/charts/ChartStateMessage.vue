<template>
  <output
    class="chart-state-message tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-2 tw:text-center"
    :title="detail"
  >
    <UiIcon
      :name="
        type === 'error'
          ? 'mdi-alert-circle-outline'
          : 'mdi-information-outline'
      "
    />
    <span>{{ text }}</span>
    <UiButton
      v-if="actionLabel"
      variant="outlined"
      size="sm"
      :loading="loading"
      @click="emit('action')"
      >{{ actionLabel }}</UiButton
    >
  </output>
</template>

<script setup lang="ts">
/** Why a chart has no lines, in place of or over its plot */
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'

withDefaults(
  defineProps<{
    text: string
    type?: 'info' | 'error'
    detail?: string
    actionLabel?: string
    loading?: boolean
  }>(),
  { type: 'info', detail: undefined, actionLabel: undefined, loading: false },
)

const emit = defineEmits<{ action: [] }>()
</script>
