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
        :aria-label="text"
        :aria-description="hint"
        :aria-keyshortcuts="ariaKeyshortcuts"
        :title="hint"
        class="kept-picture__flip"
        :class="{ 'kept-picture__flip--on': isOn }"
        data-testid="flip-picture"
        @pointerdown="onPointerdown"
        @pointerup="onPointerup"
        @pointercancel="onPointercancel"
        @keydown="onKeydown"
        @blur="letGo"
        @click="onClick"
        @contextmenu.prevent
      >
        <!-- Both have their room at all times, so that nothing moves under the
             pointer that holds the button -->
        <span class="kept-picture__faces">
          <span
            class="kept-picture__face"
            :class="{ 'kept-picture__face--hidden': isOn }"
          >
            <UiIcon
              v-if="status === 'failed'"
              name="mdi-alert-circle-outline"
            />
            <span class="kept-picture__text">{{ text }}</span>
          </span>
          <span
            v-if="status === 'ready'"
            class="kept-picture__face"
            :class="{ 'kept-picture__face--hidden': !isOn }"
            data-testid="kept-title"
          >
            <span class="kept-picture__side">B</span>{{ ' ' }}
            <span class="kept-picture__text">{{ name }}</span>
          </span>
        </span>
        <ShortcutBadge shortcut="spatialDisplay.keptPicture" />
      </UiButton>
      <!-- As an icon: its text would leave no room for the name -->
      <UiIconButton
        v-if="status === 'failed'"
        icon="mdi-refresh"
        :label="t('mapStatus.retry')"
        class="tw:shrink-0"
        @click="emit('retry')"
      />
      <UiDivider vertical />
      <UiIconButton
        icon="mdi-close"
        :label="t('keptPicture.stop')"
        class="tw:shrink-0"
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
 * On the map: says which picture is kept, and that the map shows it. Flips the
 * map to it: for as long as a pointer or a key is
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
import { isEscapeUsedElsewhere } from '@/lib/dashboard/escape'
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
  /** The time of the kept picture, and what else differs from the map */
  name: string
  /** A tool to draw is on, which Escape is for */
  isDrawing?: boolean
}>()
/** The map shows the kept picture */
const isOn = defineModel<boolean>({ default: false })
const emit = defineEmits<{ drop: []; retry: [] }>()

const { t } = useI18n()
const { onFocusin, onFocusout } = useMapFocusReturn()
const { ariaKeyshortcuts } = useDefinedShortcutHint(
  'spatialDisplay.keptPicture',
)

// Always with the name: a touch screen has no tooltip
const text = computed(() => {
  const key = props.status === 'ready' ? 'hold' : props.status
  const label = t(`keptPicture.${key}`)
  return `${label}: ${props.name}`
})
const hint = computed(() => {
  if (props.status === 'ready') return t('keptPicture.holdHint')
  if (props.status === 'same') return t('keptPicture.sameHint')
  return undefined
})

/** What holds the button: a key or a pointer */
type Holder = string | number
let press: { startedAt: number; wasOn: boolean; by: Holder } | undefined

function start(by: Holder) {
  if (props.status !== 'ready' || press) return
  press = { startedAt: performance.now(), wasOn: isOn.value, by }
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
  start(event.pointerId)
}
function onPointerup(event: PointerEvent) {
  releasedAt = event.timeStamp
  if (press?.by === event.pointerId) end()
}
// Not of a second finger
function onPointercancel(event: PointerEvent) {
  if (press?.by === event.pointerId) letGo()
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
  if (!event.repeat) start(event.key.toLowerCase())
}
useEventListener(window, 'keyup', (event) => {
  if (event.key.toLowerCase() !== press?.by) return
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
// B that stays on goes away as well, from the map. Before the dashboard, and
// after the card of a location
useEventListener(
  document,
  'keydown',
  (event) => {
    if (!isOn.value || press || props.isDrawing) return
    if (isEscapeUsedElsewhere(event)) return
    const { target } = event
    const isMap =
      target instanceof HTMLCanvasElement &&
      root.value?.closest('.weboc-pane')?.contains(target)
    if (!isMap) return
    event.preventDefault()
    isOn.value = false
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
useDefinedShortcut(
  'spatialDisplay.keptPicture',
  (event) => start(event.key.toLowerCase()),
  {
    when: () => props.status === 'ready' && isKeyForThisMap(),
  },
)

// Not at first: then only the control has come
const spoken = ref('')
watch([isOn, () => props.status], ([isOn, status], [wasOn, formerStatus]) => {
  if (status === 'failed' && formerStatus !== 'failed') {
    spoken.value = text.value
  } else if (isOn !== wasOn) {
    spoken.value = isOn
      ? t('keptPicture.spokenB', { name: props.name })
      : t('keptPicture.spokenA')
  }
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
  height: auto;
  min-height: var(--ui-control-height);
  align-self: stretch;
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

.kept-picture__faces {
  display: grid;
  min-width: 0;
  padding-block: 2px;
}

.kept-picture__face {
  grid-area: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
}

.kept-picture__face--hidden {
  visibility: hidden;
}

.kept-picture__side {
  flex: none;
  min-width: 1.6em;
  padding-inline: 0.4em;
  border-radius: var(--ui-radius-control);
  background: var(--ui-on-primary);
  color: var(--ui-primary);
  font-weight: 700;
  line-height: 1.6;
  text-align: center;
}

.kept-picture__text {
  /* On more lines when it has much to say on a narrow map. Never cut off: the
     end tells two runs with the same T0 apart, and touch has no tooltip */
  min-width: 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  text-align: start;
  white-space: normal;
}
</style>
