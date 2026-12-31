<template>
  <UiButton
    :variant="disabled ? 'text' : 'filled'"
    :disabled="disabled"
    :prepend-icon="icon"
    :loading="loading"
    @click="emit('click', $event)"
  >
    {{ title ?? t('analysis.createChart') }}
  </UiButton>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
interface Props {
  disabled?: boolean
  loading?: boolean
  title?: string
  icon?: string
}
withDefaults(defineProps<Props>(), {
  title: undefined,
  icon: 'mdi-plus',
})

const emit = defineEmits(['click'])
const { t } = useI18n()
</script>
