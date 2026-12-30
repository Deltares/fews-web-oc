<template>
  <div
    v-if="htmlText"
    class="html-content"
    v-html="htmlText"
    v-restore-styles
    v-below-page-heading
  ></div>
  <UiAlert
    v-else
    variant="tonal"
    class="tw:m-10"
    :text="t('documents.resourceNotFound')"
  />
</template>

<script setup lang="ts">
import { computedAsync } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { vBelowPageHeading } from '@/directives/belowPageHeading'
import { vRestoreStyles } from '@/directives/restoreStyles'
import UiAlert from '@/components/ui/alert/UiAlert.vue'

const { t } = useI18n()

interface Props {
  url: string | undefined
}

const props = defineProps<Props>()

const htmlText = computedAsync(async () => {
  if (!props.url) return

  try {
    const response = await fetch(props.url)
    const text = await response.text()
    if (response.ok) {
      // Remove style since this leaks into our global styles
      return text.replaceAll(/<style>(.|\n)*?<\/style>/g, '')
    }
  } catch (error) {
    // Handle fetch error
  }
})
</script>

<style scoped>
.html-content {
  height: 100%;
  overflow-y: auto;
}

.html-content :deep(ul) {
  padding: revert;
}
</style>
