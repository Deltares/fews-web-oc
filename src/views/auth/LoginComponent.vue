<template>
  <UiButton v-if="requiresLogin" @click="login">Sign in</UiButton>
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

import { onMounted, ref, watch } from 'vue'
import { authenticationManager } from '../../services/authentication/AuthenticationManager.js'
import { configManager } from '@/services/application-config'
import { useRoute } from 'vue-router'
import type { User } from 'oidc-client-ts'
import {
  initialsFromUpperCaseName,
  initialsFromPreferredUserName,
} from '@/lib/auth/initials.ts'

import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const hideUserIdentity =
  String(configManager.get('VITE_AUTH_HIDE_USER_IDENTITY')).toLowerCase() ===
  'true'
const route = useRoute()
const initials = ref('')
const roles = ref([''])
const name = ref('')
const user = ref<User | null>(null)
const requiresLogin = ref(true)

function setUser() {
  authenticationManager.userManager
    .getUser()
    .then((response) => {
      user.value = response
    })
    .catch((err) => {
      console.error({ err })
    })
}

authenticationManager.userManager.events.addUserLoaded(() => {
  requiresLogin.value = false
  setUser()
})

onMounted((): void => {
  setUser()
})

watch(user, () => {
  if (user.value === null) {
    requiresLogin.value = true
  } else {
    requiresLogin.value = false
    name.value = ''
    initials.value = ''
    if (user.value.profile?.name !== undefined) {
      name.value = user.value.profile.name
      initials.value = initialsFromUpperCaseName(user.value.profile.name)
      roles.value = user.value.profile.roles
        ? (user.value.profile.roles as string[])
        : []
    } else if (user.value.profile?.preferred_username !== undefined) {
      name.value = user.value.profile.preferred_username
      initials.value = initialsFromPreferredUserName(
        user.value.profile.preferred_username,
      )
      roles.value = user.value.profile.roles
        ? (user.value.profile.roles as string[])
        : []
    }
  }
})

function login(): void {
  authenticationManager.userManager.signinRedirect({
    state: encodeURIComponent(route.fullPath),
  })
}

function logout(): void {
  requiresLogin.value = true
  authenticationManager.userManager.signoutRedirect({ state: '/login' })
}
</script>
