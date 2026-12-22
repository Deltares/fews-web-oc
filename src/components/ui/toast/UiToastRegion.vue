<template>
  <ToastRegion
    :toaster="toaster"
    :side="side"
    :align="align"
    :max-visible="maxVisible"
    expanded
    :aria-label="label ?? t('common.notifications')"
    :class="toastRegionClasses"
    data-name="ui-toast-region"
  >
    <template #default="{ toast: item }">
      <Toast :class="toastClasses" data-name="ui-toast">
        <span
          v-if="item.type !== 'default'"
          class="tw:flex tw:h-(--ui-control-height) tw:shrink-0 tw:items-center"
        >
          <UiProgressCircular v-if="item.type === 'loading'" />
          <UiIcon v-else :name="toastIcons[item.type]" />
        </span>
        <div
          class="tw:min-w-0 tw:grow tw:self-center tw:py-1.5 tw:leading-normal tw:break-words"
        >
          <ToastTitle class="tw:font-medium" />
          <ToastDescription class="tw:opacity-90" />
        </div>
        <ToastAction
          v-if="item.action"
          :class="buttonClasses('text', { size: 'sm' })"
          class="tw:mt-1"
        />
        <ToastClose v-if="item.cancel" :action="item.cancel.onCancel">
          <template #render="{ props: cancelProps }">
            <button
              v-bind="cancelProps"
              :class="buttonClasses('text', { size: 'sm' })"
              class="tw:mt-1"
            >
              {{ item.cancel.label }}
            </button>
          </template>
        </ToastClose>
        <ToastClose v-if="item.dismissible !== false">
          <template #render="{ props: closeProps }">
            <UiIconButton
              v-bind="closeProps"
              icon="mdi-close"
              size="sm"
              class="tw:mt-1"
              :label="t('common.close')"
            />
          </template>
        </ToastClose>
      </Toast>
    </template>
  </ToastRegion>
</template>

<script setup lang="ts">
/**
 * Shows the toasts of `toaster` (by default the shared `toast`), newest
 * nearest to the edge. They are announced to screen readers without taking
 * focus; errors interrupt. Hovering or focusing them pauses their timers; F6
 * moves focus to the newest one and back, Escape or a swipe dismisses one.
 * Place it once, near the root of the app.
 */
import { useUiI18n } from '../config'
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from '@ui-sdk/vue/toast'
import UiIcon from '../icon/UiIcon.vue'
import UiIconButton from '../button/UiIconButton.vue'
import UiProgressCircular from '../progress/UiProgressCircular.vue'
import { buttonClasses } from '../button/variants'
import { toastClasses, toastIcons, toastRegionClasses } from './classes'
import { toast, type UiToaster } from './toaster'

withDefaults(
  defineProps<{
    toaster?: UiToaster
    side?: 'top' | 'bottom'
    align?: 'start' | 'center' | 'end'
    maxVisible?: number
    /** Name of the region for screen readers */
    label?: string
  }>(),
  {
    toaster: () => toast,
    side: 'bottom',
    align: 'start',
    maxVisible: 3,
    label: undefined,
  },
)

const { t } = useUiI18n()
</script>
