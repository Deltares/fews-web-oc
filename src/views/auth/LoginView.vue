<template>
  <UiLayout full-height>
    <UiMain
      class="weboc-login__main"
      :style="backgroundStyle"
      data-testid="login-main"
    >
      <div class="weboc-login__container">
        <img
          v-if="logo"
          :src="logo"
          :alt="`${appName} logo`"
          class="weboc-login__logo"
        />
        <h1 class="weboc-login__title">
          {{ appName }}
        </h1>
        <UiButton
          @click="login"
          v-bind="buttonProps"
          :variant="buttonVariant"
          :style="{
            backgroundColor:
              buttonProps.color === 'primary' ? undefined : buttonProps.color,
          }"
          class="weboc-login__button"
        >
          {{ buttonProps.text }}</UiButton
        >
      </div>
    </UiMain>
  </UiLayout>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import UiLayout from '@/components/ui/layout/UiLayout.vue'
import UiMain from '@/components/ui/layout/UiMain.vue'

import { computed, onMounted, ref } from 'vue'
import { configManager } from '@/services/application-config'
import { useRoute } from 'vue-router'
import { authenticationManager } from '@/services/authentication/AuthenticationManager.js'

import { useBranding } from '@/services/useBranding'

const route = useRoute()

const buttonProps = ref({
  prependIcon: 'mdi-login',
  text: 'Login',
  color: 'primary',
  variant: 'elevated',
})

const buttonVariant = computed(() => {
  const variant = buttonProps.value.variant
  if (variant === 'text' || variant === 'tonal' || variant === 'outlined')
    return variant
  return variant === 'plain' ? 'text' : 'filled'
})
// The branding, VITE_APP_NAME or the default; the background and logo come
// from the branding, otherwise from the login style sheet (css/login.css)
const { appName, logo, loginBackground } = useBranding()

const backgroundStyle = computed(() =>
  loginBackground.value
    ? {
        backgroundImage: `url(${JSON.stringify(loginBackground.value)})`,
        backgroundPosition: 'center',
        backgroundSize: 'cover',
      }
    : undefined,
)

onMounted(() => {
  document.title = appName.value

  const buttonPropsSetting = configManager.getWithDefault(
    'VITE_LOGIN_BUTTON_PROPS',
    {},
  )
  if (typeof buttonPropsSetting === 'string') {
    try {
      Object.assign(buttonProps.value, JSON.parse(buttonPropsSetting))
    } catch (e) {
      console.error('Failed to parse VITE_LOGIN_BUTTON_PROPS', e)
    }
  } else if (buttonPropsSetting !== null && buttonPropsSetting !== undefined) {
    Object.assign(buttonProps.value, buttonPropsSetting)
  }
})

function login(): void {
  const redirect = route.query.redirect ?? '/'
  authenticationManager.userManager.signinRedirect({ state: redirect })
}
</script>

<style>
.weboc-login__logo {
  display: block;
  max-width: 100%;
  max-height: 96px;
  margin: 0 auto 16px;
}
</style>
