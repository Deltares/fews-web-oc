<template>
  <ControlChip :aria-label="t('keptPicture.compare')" class="tw:min-w-0">
    <span
      ref="root"
      class="kept-picture"
      @focusin="onFocusin"
      @focusout="onFocusout"
    >
      <UiButton
        :disabled="status !== 'ready'"
        focusable-when-disabled
        :active="isOn"
        :aria-pressed="isOn"
        :aria-description="hint"
        :aria-keyshortcuts="ariaKeyshortcuts"
        :title="hint"
        class="kept-picture__flip"
        :class="{ 'kept-picture__flip--on': isOn }"
        data-testid="flip-picture"
        @pointerdown="onPointerdown"
        @pointerup="onPointerup"
        @pointercancel="letGo"
        @keydown="onKeydown"
        @blur="letGo"
        @click="onClick"
        @contextmenu.prevent
      >
        <UiIcon v-if="status === 'failed'" name="mdi-alert-circle-outline" />
        <span class="kept-picture__text">{{ text }}</span>
        <ShortcutBadge shortcut="spatialDisplay.keptPicture" />
      </UiButton>
      <UiButton
        v-if="status === 'failed'"
        size="sm"
        variant="outlined"
        @click="emit('retry')"
        >{{ t('mapStatus.retry') }}</UiButton
      >
      <UiDivider vertical />
      <UiIconButton
        icon="mdi-close"
        :label="t('keptPicture.stop')"
        @click="emit('drop')"
      />
    </span>
    <!-- Always there, so that a screen reader says a text that appears in it -->
    <span class="tw:sr-only" aria-live="polite" data-testid="flip-spoken">{{
      spoken
    }}</span>
  </ControlChip>
</template>

<script setup lang="ts">
/**
 * Flips the map to the kept picture: for as long as a pointer or a key is
 * held, or after a short press until the next one.
 */
import { useEventListener } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import type { KeptStatus } from '@/services/useKeptPicture'
import { useMapFocusReturn } from '@/services/useMapFocusReturn'
import {
  useDefinedShortcut,
  useDefinedShortcutHint,
} from '@/services/useShortcut'

/** A press that takes longer is a hold */
const HOLD_MS = 350
/** A click so soon after a pointer is of that pointer */
const CLICK_MS = 500

const props = defineProps<{
  status: KeptStatus
  /** What differs from the picture on the map */
  name: string
}>()
/** The map shows the kept picture */
const isOn = defineModel<boolean>({ default: false })
const emit = defineEmits<{ drop: []; retry: [] }>()

const { t } = useI18n()
const { onFocusin, onFocusout } = useMapFocusReturn()
const { ariaKeyshortcuts } = useDefinedShortcutHint(
  'spatialDisplay.keptPicture',
)

const text = computed(() =>
  props.status === 'ready'
    ? `${t('keptPicture.hold')} ${props.name}`
    : t(`keptPicture.${props.status}`),
)
const hint = computed(() => {
  if (props.status === 'ready') return t('keptPicture.holdHint')
  if (props.status === 'same') {
    return t('keptPicture.sameHint', { name: props.name })
  }
  return `B: ${props.name}`
})

let press: { startedAt: number; wasOn: boolean; key?: string } | undefined

function start(key?: string) {
  if (props.status !== 'ready' || press) return
  press = { startedAt: performance.now(), wasOn: isOn.value, key }
  isOn.value = true
}
function end() {
  if (!press) return
  const isShort = performance.now() - press.startedAt < HOLD_MS
  isOn.value = isShort && !press.wasOn
  press = undefined
}
function letGo() {
  if (!press) return
  press = undefined
  isOn.value = false
}
watch(
  () => props.status,
  (status) => {
    if (status !== 'ready') press = undefined
  },
)

let releasedAt = -Infinity
function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  // Also when it is let go beside the button
  const button = event.currentTarget as HTMLElement
  button.setPointerCapture(event.pointerId)
  start()
}
function onPointerup(event: PointerEvent) {
  releasedAt = event.timeStamp
  end()
}
// Of a screen reader, which has no pointer and no keys
function onClick(event: MouseEvent) {
  if (event.timeStamp - releasedAt < CLICK_MS) return
  if (props.status === 'ready') isOn.value = !isOn.value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOn.value) {
    event.preventDefault()
    letGo()
    isOn.value = false
  }
  if (event.key !== 'Enter' && event.key !== ' ') return
  // Else the browser clicks as well
  event.preventDefault()
  if (!event.repeat) start(event.key)
}
useEventListener(window, 'keyup', (event) => {
  if (!press?.key || event.key.toLowerCase() !== press.key.toLowerCase()) return
  event.preventDefault()
  end()
})
useEventListener(
  window,
  'keydown',
  (event) => {
    if (event.key !== 'Escape' || !press) return
    event.preventDefault()
    letGo()
  },
  { capture: true },
)
useEventListener(window, 'blur', letGo)
useEventListener(document, 'visibilitychange', letGo)

// In a dashboard the key is for the map that has the focus or the pointer
const root = useTemplateRef<HTMLElement>('root')
const isInDashboard = !!useDashboardPanel()
function isKeyForThisMap(): boolean {
  if (!isInDashboard) return true
  const pane = root.value?.closest('.weboc-pane')
  return !!pane?.matches(':hover, :focus-within')
}
useDefinedShortcut('spatialDisplay.keptPicture', (event) => start(event.key), {
  when: () => props.status === 'ready' && isKeyForThisMap(),
})

// Not at first: then only the control has come
const spoken = ref('')
watch(isOn, (isOn) => {
  spoken.value = isOn
    ? t('keptPicture.spokenB', { name: props.name })
    : t('keptPicture.spokenA')
})
</script>

<style scoped>
.kept-picture {
  display: flex;
  align-items: center;
  min-width: 0;
}

/* A long press selects nothing, moves nothing and opens no menu */
.kept-picture__flip {
  flex-shrink: 1;
  min-width: 0;
  text-transform: none;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}

.kept-picture__flip > :deep(span) {
  min-width: 0;
}

.kept-picture__flip--on {
  background: var(--ui-primary);
  color: var(--ui-on-primary);
}

.kept-picture__text {
  /* On two lines when it has much to say on a narrow map */
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  text-align: start;
  white-space: normal;
}
</style>
