<template>
  <UiAlert class="tw:m-10">{{ t('layout.componentNotImplemented') }}</UiAlert>
  <Teleport defer to="#web-oc-sidebar-target">
    <UiAlert class="tw:m-2">{{ t('layout.menuNotImplemented') }}</UiAlert>
  </Teleport>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
