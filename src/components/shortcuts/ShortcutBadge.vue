<template>
  <span ref="marker" hidden />
  <Teleport v-if="visible" to="body">
    <kbd
      aria-hidden="true"
      data-name="shortcut-badge"
      class="shortcut-badge"
      :style="position"
      >{{ text }}</kbd
    >
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Shows the keys of a shortcut on the element it acts on while the shortcut
 * hints are on (see `showShortcutHints`). Place it inside that element. The
 * badge is teleported to the body, so a scroll container or the map does not
 * clip or cover it, and it is hidden from screen readers, which get the keys
 * from `aria-keyshortcuts`.
 */
import { computed, useTemplateRef, watch } from 'vue'
import { useElementBounding } from '@vueuse/core'
import {
  getShortcutDefinition,
  isSingleKeyShortcut,
  type RegisteredShortcutId,
} from '@/lib/shortcuts/definitions'
import {
  useDefinedShortcutHint,
  useSingleKeyShortcutsEnabled,
} from '@/services/useShortcut'
import { shortcutHintsActive } from '@/services/useShortcut/hints'

const props = defineProps<{ shortcut: RegisteredShortcutId }>()

const marker = useTemplateRef<HTMLElement>('marker')
const anchor = computed(() => {
  const parent = marker.value?.parentElement
  return parent?.closest<HTMLElement>('button, a, [role="button"]') ?? parent
})
const bounds = useElementBounding(anchor)
// The element can move without resizing, e.g. when an image next to it loads,
// so measure it again when the hints are shown.
watch(shortcutHintsActive, (active) => {
  if (active) bounds.update()
})

const { text } = useDefinedShortcutHint(props.shortcut)
const singleKeyEnabled = useSingleKeyShortcutsEnabled()

const visible = computed(
  () =>
    shortcutHintsActive.value &&
    bounds.width.value > 0 &&
    (singleKeyEnabled.value ||
      !isSingleKeyShortcut(getShortcutDefinition(props.shortcut).keys)),
)

// Over the top end corner of the element
const position = computed(() => ({
  top: `${Math.max(bounds.top.value - 6, 2)}px`,
  left: `${Math.max(bounds.right.value - 12, 2)}px`,
}))
</script>

<style scoped>
.shortcut-badge {
  position: fixed;
  z-index: 10000;
  pointer-events: none;
  background: var(--ui-primary);
  color: var(--ui-on-primary);
  border-color: transparent;
  box-shadow: var(--ui-shadow-raised);
}
</style>
