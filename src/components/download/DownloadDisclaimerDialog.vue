<template>
  <UiDialog
    :open="store.isVisible"
    max-width="80%"
    :title="t('download.disclaimer.download')"
    persistent
    @update:open="(value) => !value && store.decline()"
  >
    <UiCard :loading="store.isLoading">
      <UiCardText class="tw:py-0 tw:whitespace-pre-wrap">
        <pre class="tw:text-xs tw:whitespace-pre-wrap">{{ store.text }}</pre>
        <UiAlert v-if="store.error" type="error" class="tw:mt-2">{{
          store.error
        }}</UiAlert>
      </UiCardText>
      <UiCardActions>
        <a
          v-if="!store.isLoading && !store.error"
          :href="store.url"
          class="tw:ms-4 tw:text-xs"
          target="_blank"
          rel="noopener noreferrer"
        >
          data-usage-agreement.txt
        </a>
        <UiSpacer />
        <UiButton @click="store.decline()">{{ t('common.cancel') }}</UiButton>
        <UiButton variant="filled" @click="store.accept()">{{
          t('download.disclaimer.accept')
        }}</UiButton>
      </UiCardActions>
    </UiCard>
  </UiDialog>
</template>

<script setup lang="ts">
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiCardActions from '@/components/ui/card/UiCardActions.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import { useI18n } from 'vue-i18n'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'

const { t } = useI18n()
const store = useDownloadDisclaimerStore()
</script>
