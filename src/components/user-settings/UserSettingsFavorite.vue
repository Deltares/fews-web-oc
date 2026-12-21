<template>
  <UiIconButton
    :icon="favorite ? 'mdi-star' : 'mdi-star-outline'"
    :label="
      label
        ? `${t('userSettings.favorite')}: ${label}`
        : t('userSettings.favorite')
    "
    :aria-pressed="favorite"
    variant="text"
    tooltip
    data-name="user-settings-favorite"
    @click="favorite = !favorite"
  />
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useI18n } from 'vue-i18n'

defineProps<{ label?: string }>()

const { t } = useI18n()
const favorite = defineModel<boolean>({ required: true })
</script>
