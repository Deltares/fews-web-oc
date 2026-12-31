<template>{{ t('auth.redirectingAfterLogout') }}</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { authenticationManager } from '../../services/authentication/AuthenticationManager'
import { useConfigStore } from '../../stores/config.ts'

const { t } = useI18n()

onMounted((): void => {
  authenticationManager.userManager
    .signoutRedirectCallback()
    .then(() => {
      const store = useConfigStore()
      store.$reset()
    })
    .catch((err) => console.error(err))
    .finally(
      () => (globalThis.location.href = import.meta.env.BASE_URL + 'login'),
    )
})
</script>
