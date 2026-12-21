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
    />
  </div>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import { type Alert, useAlertsStore } from '@/stores/alerts'

const alertsStore = useAlertsStore()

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
