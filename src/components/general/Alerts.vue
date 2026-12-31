<template>
  <div
    v-if="alertsStore.hasAlerts"
    ref="container"
    class="alerts__container"
    @focusin="rememberFocus"
  >
    <UiAlert
      v-for="alert in alertsStore.alerts"
      :key="alert.id"
      :type="alert.type"
      :text="alert.message"
      closable
      :close-label="t('alerts.close', { message: alert.message })"
      @close="onCloseAlert(alert)"
    >
      <template v-if="alert.result && canShowRuns" #actions>
        <UiButton
          size="sm"
          variant="text"
          class="tw:-my-0.5 tw:shrink-0"
          :aria-label="`${t('whatIfRuns.showResult')}: ${alert.result.name}`"
          @click="showResult(alert, alert.result)"
        >
          {{ t('whatIfRuns.showResult') }}
        </UiButton>
      </template>
    </UiAlert>
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { useShowRun } from '@/services/useShowRun'
import { type Alert, useAlertsStore } from '@/stores/alerts'

const { t } = useI18n()
const alertsStore = useAlertsStore()
const { canShowRuns, showRun } = useShowRun()

const container = useTemplateRef('container')
/** What had the focus before it came to the alerts */
let previousFocus: HTMLElement | null = null

function rememberFocus({ relatedTarget }: FocusEvent) {
  const isOutside = !container.value?.contains(relatedTarget as Node | null)
  if (isOutside) previousFocus = relatedTarget as HTMLElement | null
}

/** Before the button with the focus goes, or the focus is nowhere */
function returnFocus() {
  if (!container.value?.contains(document.activeElement)) return
  if (previousFocus?.isConnected) {
    previousFocus.focus()
    return
  }
  const main = document.querySelector<HTMLElement>('main')
  main?.setAttribute('tabindex', '-1')
  main?.focus({ preventScroll: true })
}

async function showResult(
  alert: Alert,
  { name, taskRun }: NonNullable<Alert['result']>,
) {
  const answer = await showRun(taskRun)
  if (answer === 'overtaken') return
  // It can be tried again when there was no answer
  if (answer !== 'failed') {
    returnFocus()
    onCloseAlert(alert)
  }
  if (answer !== 'shown') {
    const text = t(`whatIfRuns.answer.${answer}`)
    const message = `${name}: ${text}`
    alertsStore.addAlert({ type: 'info', message })
  }
}

function onCloseAlert(alert: Alert) {
  alertsStore.removeAlert(alert.id)
}
</script>

<style scoped>
.alerts__container {
  position: absolute;
  width: 500px;
  max-width: 100%;
  bottom: 0;
  inset-inline-start: 0;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
}
</style>
