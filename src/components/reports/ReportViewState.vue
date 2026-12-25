<template>
  <!-- Always rendered, so that changes of its text are announced -->
  <div
    role="status"
    :class="
      message
        ? 'tw:flex tw:h-full tw:w-full tw:items-center tw:justify-center tw:gap-3 tw:text-(--ui-muted)'
        : 'tw:sr-only'
    "
  >
    <UiProgressCircular v-if="state === 'loading'" size="md" />
    <span v-if="message">{{ message }}</span>
  </div>

  <div
    v-if="alert"
    class="tw:box-border tw:flex tw:h-full tw:w-full tw:items-center tw:justify-center tw:p-6"
  >
    <UiAlert
      :type="alert.type"
      variant="tonal"
      :title="alert.title"
      :icon="false"
      class="tw:w-full tw:max-w-lg"
    >
      <div v-if="analysisTime && state !== 'reports-error'">
        {{ t('reports.analysisTimeLabel', { time: analysisTime }) }}
      </div>
      <UiButton
        v-if="alert.action"
        variant="outlined"
        class="tw:mt-3 tw:bg-(--ui-surface)!"
        @click="alert.action.run"
      >
        {{ alert.action.text }}
      </UiButton>
    </UiAlert>
  </div>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

export type ReportViewStatus =
  'loading' | 'empty' | 'ready' | 'reports-error' | 'report-error' | 'missing'

interface Props {
  state: ReportViewStatus
  analysisTime?: string
  canShowCurrent?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ retry: []; showCurrent: [] }>()

const { t } = useI18n()

const message = computed(() => {
  if (props.state === 'loading') return t('reports.loadingReport')
  if (props.state === 'empty') return t('reports.noReportAvailable')
  return undefined
})

const alert = computed(() => {
  const retry = { text: t('reports.tryAgain'), run: () => emit('retry') }
  switch (props.state) {
    case 'reports-error':
      return {
        type: 'error' as const,
        title: t('reports.listLoadErrorTitle'),
        action: retry,
      }
    case 'report-error':
      return {
        type: 'error' as const,
        title: t('reports.loadErrorTitle'),
        action: retry,
      }
    case 'missing':
      return {
        type: 'warning' as const,
        title: t('reports.noLongerAvailableTitle'),
        action: props.canShowCurrent
          ? {
              text: t('reports.showCurrentReport'),
              run: () => emit('showCurrent'),
            }
          : undefined,
      }
    default:
      return undefined
  }
})
</script>
