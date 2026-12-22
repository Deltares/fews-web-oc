<template>
  <UiIconButton
    icon="mdi-account"
    :label="t('workflow.myTasks')"
    :active="showCurrentUserOnly"
    :aria-pressed="showCurrentUserOnly"
    @click="showCurrentUserOnly = !showCurrentUserOnly"
  />
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const showCurrentUserOnly = defineModel<boolean>({ required: true })
</script>
