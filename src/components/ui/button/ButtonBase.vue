<template>
  <Button
    :disabled="disabled || loading"
    :focusable-when-disabled="loading || focusableWhenDisabled"
    :pending-announcement="pendingAnnouncement ?? t('common.loading')"
    :data-loading="loading ? '' : undefined"
    :data-active="active ? '' : undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <template #default="{ state }">
      <span
        class="tw:inline-flex tw:items-center tw:justify-center tw:gap-(--ui-control-gap)"
        :class="(loading || state.pending) && 'tw:opacity-0'"
      >
        <slot />
      </span>
      <span
        v-if="loading || state.pending"
        class="tw:absolute tw:inset-0 tw:flex tw:items-center tw:justify-center"
      >
        <UiProgressCircular :size="spinnerSize" />
      </span>
    </template>
  </Button>
</template>

<script setup lang="ts">
/**
 * The behavior every button shares: ui-sdk.dev Button (pending while a
 * Promise returned by @click runs), plus `loading` and `active` set by the
 * caller. While busy, a spinner replaces the content but the content keeps
 * its place and accessible name. Classes and native attributes are passed
 * through by UiButton, UiIconButton and UiToggle.
 */
import { useI18n } from 'vue-i18n'
import { Button } from '@ui-sdk/vue/button'
import UiProgressCircular from '../progress/UiProgressCircular.vue'
import type { UiIconSize } from '../icon/icon'

withDefaults(
  defineProps<{
    disabled?: boolean
    loading?: boolean
    active?: boolean
    focusableWhenDisabled?: boolean
    pendingAnnouncement?: string
    spinnerSize?: UiIconSize
  }>(),
  {
    disabled: false,
    loading: false,
    active: false,
    focusableWhenDisabled: false,
    pendingAnnouncement: undefined,
    spinnerSize: 'md',
  },
)

const { t } = useI18n()
</script>
