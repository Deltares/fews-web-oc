<template>
  <!-- Renderless component -->
  <slot />
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue'
import {
  type NavigationGuardNext,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  type RouteLocationNormalized,
} from 'vue-router'

interface Props {
  when: boolean
  /** Also ask when the user leaves the route, not only when it is updated */
  guardLeave?: boolean
}

interface Emits {
  confirm: []
  cancel: []
}

const { when, guardLeave = false } = defineProps<Props>()

const emit = defineEmits<Emits>()

let pendingNext: NavigationGuardNext | null = null

// ---- Router navigation guard ----
function askBeforeNavigation(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  next: NavigationGuardNext,
): void {
  // A query update does not leave the current display.
  if (!when || to.path === from.path) {
    next()
    return
  }

  pendingNext = next
  emit('confirm')
}

onBeforeRouteUpdate(askBeforeNavigation)
onBeforeRouteLeave((to, from, next) => {
  if (guardLeave) askBeforeNavigation(to, from, next)
  else next()
})

// ---- Browser refresh / tab close ----
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (!when) return
  event.preventDefault()
}

onMounted(() => {
  globalThis.addEventListener('beforeunload', handleBeforeUnload)
})

onBeforeUnmount(() => {
  globalThis.removeEventListener('beforeunload', handleBeforeUnload)
})

// ---- Exposed methods ----
function allowNavigation(): void {
  if (pendingNext) {
    pendingNext()
    pendingNext = null
  }
}

function cancelNavigation(): void {
  if (pendingNext) {
    pendingNext(false)
    pendingNext = null
  }
}

defineExpose({
  allowNavigation,
  cancelNavigation,
})
</script>
