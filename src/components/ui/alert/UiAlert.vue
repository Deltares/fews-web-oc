<template>
  <div
    v-if="model"
    :role="type === 'error' || type === 'warning' ? 'alert' : 'status'"
    data-name="ui-alert"
    :data-type="type"
    :data-variant="variant"
    :class="[
      'tw:relative tw:flex tw:items-start tw:gap-3 tw:rounded-container',
      'tw:border-solid tw:border-(length:--ui-border-width)',
      'tw:px-(--ui-control-px) tw:py-[calc(var(--ui-control-px)*0.75)]',
      'tw:text-(length:--ui-font-size) tw:leading-normal',
      'tw:[--ui-button-text-text:currentColor] tw:[--ui-hover:color-mix(in_srgb,currentColor_8%,transparent)]',
      variants[variant],
    ]"
    :style="colorStyle"
  >
    <span
      v-if="iconName"
      class="tw:flex tw:h-[1lh] tw:shrink-0 tw:items-center"
    >
      <UiIcon :name="iconName" />
    </span>
    <div class="tw:min-w-0 tw:grow">
      <div v-if="title" data-name="ui-alert-title" class="tw:font-semibold">
        {{ title }}
      </div>
      <slot>{{ text }}</slot>
    </div>
    <slot name="actions" />
    <UiIconButton
      v-if="closable"
      icon="mdi-close"
      :label="closeLabel ?? t('common.close')"
      size="sm"
      class="tw:-my-0.5"
      @click="close"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * A message in the page, the replacement of v-alert. Errors and warnings
 * are an `alert` (announced right away), info and success a `status`.
 * `closable` adds a close button; v-model (default true) hides the alert,
 * and `close` tells that the user closed it.
 *
 * The icon follows the type; `icon` sets another, `:icon="false"` hides it.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '../icon/UiIcon.vue'
import UiIconButton from '../button/UiIconButton.vue'

export type UiAlertType = 'info' | 'success' | 'warning' | 'error'
export type UiAlertVariant = 'filled' | 'tonal' | 'outlined'

const props = withDefaults(
  defineProps<{
    type?: UiAlertType
    variant?: UiAlertVariant
    title?: string
    text?: string
    icon?: string | false
    closable?: boolean
    /** Accessible name of the close button; default "Close" */
    closeLabel?: string
  }>(),
  {
    type: 'info',
    variant: 'filled',
    title: undefined,
    text: undefined,
    icon: undefined,
    closable: false,
    closeLabel: undefined,
  },
)

const emit = defineEmits<{ close: [] }>()
const model = defineModel<boolean>({ default: true })
const { t } = useI18n()

const icons: Record<UiAlertType, string> = {
  info: 'mdi-information',
  success: 'mdi-check-circle',
  warning: 'mdi-alert-circle',
  error: 'mdi-close-circle',
}

const variants: Record<UiAlertVariant, string> = {
  filled:
    'tw:border-transparent tw:bg-(--ui-alert-color) tw:text-(--ui-alert-on-color)',
  tonal:
    'tw:border-transparent tw:bg-[color-mix(in_srgb,var(--ui-alert-color)_12%,var(--ui-surface))] tw:text-[color-mix(in_srgb,var(--ui-alert-color)_75%,var(--ui-contrast))]',
  outlined:
    'tw:border-(--ui-alert-color) tw:bg-transparent tw:text-[color-mix(in_srgb,var(--ui-alert-color)_75%,var(--ui-contrast))]',
}

const iconName = computed(() =>
  props.icon === false ? undefined : (props.icon ?? icons[props.type]),
)

const colorStyle = computed(() => ({
  '--ui-alert-color': `var(--ui-${props.type})`,
  '--ui-alert-on-color': `var(--ui-on-${props.type})`,
}))

function close() {
  model.value = false
  emit('close')
}
</script>
