<template>
  <div class="alerts__container" v-if="alertsStore.hasAlerts">
    <UiAlert
      v-for="alert in alertsStore.alerts"
      :key="alert.id"
      :type="alert.type"
      :text="alert.message"
      closable
      :close-label="'Close alert: ' + alert.message"
      @close="onCloseAlert(alert)"
    >
      <template v-if="alert.resultOf && canShowRuns" #actions>
        <UiButton
          size="sm"
          variant="text"
          class="tw:-my-0.5 tw:shrink-0"
          @click="showResult(alert, alert.resultOf)"
        >
          {{ t('whatIfRuns.showResult') }}
        </UiButton>
      </template>
    </UiAlert>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import type { TaskRun } from '@/lib/taskruns'
import { useShowRun } from '@/services/useShowRun'
import { type Alert, useAlertsStore } from '@/stores/alerts'

const { t } = useI18n()
const alertsStore = useAlertsStore()
const { canShowRuns, showRun } = useShowRun()

async function showResult(alert: Alert, run: TaskRun) {
  const answer = await showRun(run)
  // It can be tried again when there was no answer
  if (answer !== 'failed') onCloseAlert(alert)
  if (answer !== 'shown') {
    const message = t(`whatIfRuns.answer.${answer}`)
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
