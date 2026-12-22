<template>
  <UiCard
    v-if="store.isConfigured"
    variant="tonal"
    class="tw:flex-row tw:items-center tw:w-full"
  >
    <UiCheckbox
      v-model="store.hasAccepted"
      :label="t('download.disclaimer.acceptText')"
      class="tw:grow"
    />
    <UiIconButton
      icon="mdi-information-outline"
      variant="text"
      size="sm"
      :label="t('download.disclaimer.viewDisclaimer')"
      :title="t('download.disclaimer.viewDisclaimer')"
      @click="store.showDisclaimer()"
    />
  </UiCard>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import { useI18n } from 'vue-i18n'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'

const { t } = useI18n()
const store = useDownloadDisclaimerStore()
</script>
