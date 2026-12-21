<template>
  <UiIconButton
    class="tw:ms-2"
    variant="tonal"
    :label="tooltipText"
    tooltip
    :icon="icon"
    :active="showCurrentUserOnly"
    :aria-pressed="showCurrentUserOnly"
    @click="toggleShowCurrentUserOnly"
  />
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const showCurrentUserOnly = defineModel<boolean>({ required: true })

const icon = computed<string>(() =>
  showCurrentUserOnly.value ? 'mdi-account' : 'mdi-account-multiple',
)
const tooltipText = computed<string>(() =>
  showCurrentUserOnly.value
    ? t('workflow.showingCurrentUsersTaskOnly')
    : t('workflow.showingAllUsersTasks'),
)

function toggleShowCurrentUserOnly(): void {
  showCurrentUserOnly.value = !showCurrentUserOnly.value
}
</script>
