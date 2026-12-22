<template>
  <Dialog
    v-model:open="open"
    :dismissible="!persistent"
    :modal="modal"
    @open-change-complete="onOpenChangeComplete"
  >
    <DialogTrigger v-if="$slots.activator">
      <template #render="{ props: triggerProps }">
        <slot name="activator" :props="triggerProps" />
      </template>
    </DialogTrigger>
    <DialogBackdrop v-if="modal" :class="dialogBackdropClasses" />
    <DialogContent
      :class="dialogContentClasses(fullscreen)"
      :style="widthStyle"
      :initial-focus="initialFocus"
      :data-fullscreen="fullscreen ? '' : undefined"
      data-name="ui-dialog"
    >
      <div
        class="tw:flex tw:shrink-0 tw:items-center tw:gap-(--ui-control-gap) tw:min-h-(--ui-control-height) tw:ps-4 tw:pe-2 tw:pt-2"
        :class="!closable && 'tw:pe-4'"
      >
        <DialogTitle
          class="tw:m-0 tw:flex-1 tw:min-w-0 tw:truncate tw:text-base tw:font-medium tw:leading-normal"
        >
          <slot name="title">{{ title }}</slot>
        </DialogTitle>
        <DialogClose v-if="closable">
          <template #render="{ props: closeProps }">
            <UiIconButton
              v-bind="closeProps"
              icon="mdi-close"
              :label="t('common.close')"
            />
          </template>
        </DialogClose>
      </div>
      <DialogDescription
        v-if="description || $slots.description"
        class="tw:m-0 tw:px-4 tw:pt-1 tw:text-(--ui-muted)"
      >
        <slot name="description">{{ description }}</slot>
      </DialogDescription>
      <div
        class="tw:min-h-0 tw:flex-1 tw:overflow-y-auto tw:px-4 tw:py-3"
        data-name="ui-dialog-body"
      >
        <slot />
      </div>
      <div
        v-if="$slots.actions"
        class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:justify-end tw:gap-2 tw:px-4 tw:pb-3"
        data-name="ui-dialog-actions"
      >
        <slot name="actions" />
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
/**
 * A modal dialog: the page behind it is inert, focus stays inside and goes
 * back to the activator when it closes. Escape closes it and, when modal, a
 * press outside too, unless it is `persistent`. With `fullscreen="auto"` (the default) it fills
 * the window on phones and in short windows on touch screens. Close it from
 * the content with `<UiDialogClose>` or v-model.
 */
import { computed } from 'vue'
import { useUiI18n } from '../config'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/vue/dialog'
import { useBreakpoints } from '@/services/useBreakpoints'
import UiIconButton from '../button/UiIconButton.vue'
import { dialogBackdropClasses, dialogContentClasses } from './classes'
import { isFullscreen, type UiDialogFullscreen } from './fullscreen'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    /** `auto` fills the window on phones; `true` always, `false` never */
    fullscreen?: UiDialogFullscreen
    /** Width when not fullscreen: px, or a CSS length */
    maxWidth?: number | string
    /** Escape and a press outside do not close it */
    persistent?: boolean
    closable?: boolean
    modal?: boolean
    /** What gets focus when it opens: by default the first focusable element */
    initialFocus?: 'content' | HTMLElement | (() => HTMLElement | null)
  }>(),
  {
    title: undefined,
    description: undefined,
    fullscreen: 'auto',
    maxWidth: 560,
    persistent: false,
    closable: true,
    modal: true,
    initialFocus: undefined,
  },
)

const emit = defineEmits<{ closed: [] }>()

const open = defineModel<boolean>('open', { default: false })

const { t } = useUiI18n()
const { width, height, coarsePointer } = useBreakpoints()

const fullscreen = computed(() =>
  isFullscreen(props.fullscreen, {
    width: width.value,
    height: height.value,
    coarsePointer: coarsePointer.value,
  }),
)

const widthStyle = computed(() => ({
  '--ui-dialog-width':
    typeof props.maxWidth === 'number' ? `${props.maxWidth}px` : props.maxWidth,
}))

function onOpenChangeComplete(isOpen: boolean) {
  if (!isOpen) emit('closed')
}
</script>
