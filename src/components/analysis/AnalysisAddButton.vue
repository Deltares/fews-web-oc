<template>
  <UiButton
    :variant="disabled ? 'text' : 'filled'"
    :disabled="disabled"
    :prepend-icon="icon"
    :loading="loading"
    @click="emit('click', $event)"
  >
    {{ title }}
  </UiButton>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
interface Props {
  disabled?: boolean
  loading?: boolean
  title?: string
  icon?: string
}
withDefaults(defineProps<Props>(), {
  title: 'Create new chart',
  icon: 'mdi-plus',
})

const emit = defineEmits(['click'])
</script>
