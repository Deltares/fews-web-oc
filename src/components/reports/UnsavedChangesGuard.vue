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

/** Only the query or the layer of a map changes, which keeps the report */
function isSameDisplay(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
): boolean {
  if (to.path === from.path) return true
  const isSameRoute = to.matched.at(-1)?.path === from.matched.at(-1)?.path
  return isSameRoute && getPlace(to) === getPlace(from)
}

function getPlace({ params }: RouteLocationNormalized): string {
  // A parameter can be a string or a list with one string
  return Object.keys(params)
    .filter((key) => key !== 'layerName' && params[key]?.length)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => `${key}=${[params[key]].flat().join('/')}`)
    .join('&')
}

// ---- Router navigation guard ----
function askBeforeNavigation(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  next: NavigationGuardNext,
): void {
  if (!when || isSameDisplay(to, from)) {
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
