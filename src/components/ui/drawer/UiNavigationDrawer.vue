<template>
  <Drawer
    v-if="temporary"
    v-model:open="open"
    :side="location"
    @open-change-complete="onOpenChangeComplete"
  >
    <DrawerBackdrop :class="drawerBackdropClasses" />
    <DrawerContent
      data-name="ui-navigation-drawer"
      :data-location="location"
      data-temporary=""
      :class="drawerContentClasses"
      :style="{ '--ui-drawer-width': cssLength(width) }"
    >
      <DrawerTitle v-if="label" class="tw:sr-only">{{ label }}</DrawerTitle>
      <component :is="tag" :aria-label="label" :class="innerClasses">
        <slot name="prepend" :rail="false" />
        <div :class="drawerScrollClasses">
          <slot :rail="false" />
        </div>
        <slot name="append" :rail="false" />
      </component>
    </DrawerContent>
  </Drawer>
  <div
    v-else
    ref="space"
    data-name="ui-navigation-drawer"
    :data-location="location"
    :data-closed="open ? undefined : ''"
    :data-rail="rail ? '' : undefined"
    :data-expanded="expanded ? '' : undefined"
    :data-instant="instant ? '' : undefined"
    :inert="!open"
    :class="drawerSpaceClasses"
    :style="{ width: widths.space }"
    @pointerenter="hovered = true"
    @pointerleave="onPointerLeave"
    @focusin="focused = true"
    @focusout="onFocusOut"
  >
    <component
      :is="tag"
      :aria-label="label"
      :class="drawerPanelClasses"
      :style="{ width: widths.panel }"
    >
      <div :class="innerClasses">
        <slot name="prepend" :rail="collapsed" />
        <div :class="drawerScrollClasses">
          <slot :rail="collapsed" />
        </div>
        <slot name="append" :rail="collapsed" />
      </div>
    </component>
  </div>
</template>

<script setup lang="ts">
/**
 * A drawer beside the main content, in place of `v-navigation-drawer`.
 * Put it in `UiLayout` next to `UiMain`. By default it takes space in the
 * layout and v-model shows and hides it. `location` is `start` or `end`, so
 * it follows the text direction.
 *
 * - `rail`: only `railWidth` wide; with `expandOnHover` it opens over the
 *   content while hovered or while focus is inside. The slots get
 *   `{ rail }`, true while narrow, to hide texts. Switching `rail` is not
 *   animated: the content next to it then resizes once.
 * - `temporary`: a modal drawer over the page (the ui-sdk.dev Drawer), for
 *   phones: focus stays inside, Escape, a press outside or a swipe close it.
 *   It closes when the drawer becomes temporary and opens again when it no
 *   longer is, like Vuetify's `mobile`.
 *
 * `tag="nav"` with a `label` makes it a navigation landmark.
 */
import { computed, ref, useTemplateRef, watch } from 'vue'
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerTitle,
} from '@ui-sdk/vue/drawer'
import { cssLength } from '../layout/length'
import {
  drawerBackdropClasses,
  drawerContentClasses,
  drawerPanelClasses,
  drawerScrollClasses,
  drawerSpaceClasses,
  drawerWidths,
} from './drawer'

const props = withDefaults(
  defineProps<{
    location?: 'start' | 'end'
    /** px, or a CSS length */
    width?: number | string
    temporary?: boolean
    rail?: boolean
    railWidth?: number | string
    expandOnHover?: boolean
    /** The accessible name; the title of a temporary drawer */
    label?: string
    tag?: 'aside' | 'nav' | 'div'
    /** v-model:open; without it the drawer starts open, unless temporary */
    open?: boolean
  }>(),
  {
    location: 'start',
    width: 256,
    temporary: false,
    rail: false,
    railWidth: 56,
    expandOnHover: false,
    label: undefined,
    tag: 'aside',
    open: undefined,
  },
)

const emit = defineEmits<{ closed: []; 'update:open': [open: boolean] }>()

const local = ref<boolean>()
const open = computed({
  get: () => props.open ?? local.value ?? !props.temporary,
  set: (value: boolean) => {
    local.value = value
    emit('update:open', value)
  },
})

const hovered = ref(false)
const focused = ref(false)

const expanded = computed(
  () =>
    props.rail &&
    props.expandOnHover &&
    open.value &&
    (hovered.value || focused.value),
)
const collapsed = computed(() => props.rail && !expanded.value)

const widths = computed(() =>
  drawerWidths({
    open: open.value,
    rail: props.rail,
    expanded: expanded.value,
    width: props.width,
    railWidth: props.railWidth,
  }),
)

const innerClasses = 'tw:flex tw:h-full tw:min-h-0 tw:w-full tw:flex-col'

watch(
  () => props.temporary,
  (temporary) => {
    open.value = !temporary
  },
)

const space = useTemplateRef('space')
const instant = ref(false)
watch(
  () => props.rail,
  () => (instant.value = true),
)
watch(
  () => props.rail,
  () => {
    // Apply the new width before the transition is back
    space.value?.getBoundingClientRect()
    instant.value = false
  },
  { flush: 'post' },
)

function onPointerLeave(event: PointerEvent) {
  hovered.value = false
  // The focus that a mouse click leaves behind does not keep the rail open
  // over the content. A finger always leaves, so there it does.
  if (
    event.pointerType !== 'touch' &&
    !space.value?.querySelector(':focus-visible')
  )
    focused.value = false
}

function onFocusOut(event: FocusEvent) {
  const target = event.currentTarget as HTMLElement
  if (!target.contains(event.relatedTarget as Node | null))
    focused.value = false
}

function onOpenChangeComplete(isOpen: boolean) {
  if (!isOpen) emit('closed')
}
</script>
