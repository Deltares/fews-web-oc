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
          :alt="t('auth.logo', { name: appName })"
          class="weboc-login__logo"
        />
        <!-- The screen says it with the button -->
        <h1 class="weboc-login__title">
          <span class="tw:sr-only">{{ t('auth.signIn') }} – </span>{{ appName }}
        </h1>
        <UiButton
          @click="login"
          v-bind="buttonProps"
          :variant="buttonVariant"
          :style="buttonStyle"
          class="weboc-login__button"
        >
          {{ buttonProps.text ?? t('auth.login') }}</UiButton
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
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useSignIn } from '@/services/useSignIn'

import { useBranding } from '@/services/useBranding'

const { t } = useI18n()
const route = useRoute()
const { signIn } = useSignIn()

const buttonProps = ref<{
  prependIcon: string
  text?: string
  color: string
  variant: string
}>({
  prependIcon: 'mdi-login',
  color: 'primary',
  variant: 'elevated',
})

const buttonVariant = computed(() => {
  const variant = buttonProps.value.variant
  if (variant === 'text' || variant === 'tonal' || variant === 'outlined')
    return variant
  return variant === 'plain' ? 'text' : 'filled'
})

const buttonStyle = computed(() => {
  const { color } = buttonProps.value
  if (!color || color === 'primary') return undefined
  switch (buttonVariant.value) {
    case 'filled':
      return { backgroundColor: color }
    case 'outlined':
      return { color, borderColor: color }
    case 'tonal':
      return {
        color,
        backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`,
      }
    case 'text':
      return { color }
  }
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

function login(): Promise<void> {
  return signIn(route.query.redirect ?? '/')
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
