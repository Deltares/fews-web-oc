<template>
  <UiButton v-if="requiresLogin" @click="login">{{
    t('auth.signIn')
  }}</UiButton>
  <UiMenu v-else>
    <UiMenuTrigger :aria-label="t('auth.accountMenu')">
      <UiIcon v-if="hideUserIdentity || !initials" name="mdi-account" />
      <template v-else>{{ initials }}</template>
    </UiMenuTrigger>
    <UiMenuContent>
      <div v-if="!hideUserIdentity && name" class="tw:p-2">{{ name }}</div>
      <UiMenuItem @select="logout">{{ t('auth.signOut') }}</UiMenuItem>
    </UiMenuContent>
  </UiMenu>
</template>
<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuTrigger,
  UiMenuContent,
  UiMenuItem,
} from '@/components/ui/menu'
import { useAccount } from '@/services/useAccount'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { hideUserIdentity, initials, name, requiresLogin, login, logout } =
  useAccount()
</script>
