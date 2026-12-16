<template>
  <div
    v-if="active || (mounted && keepMounted)"
    v-show="active"
    data-name="ui-window-item"
    :data-selected="active ? '' : undefined"
    class="tw:min-h-0 tw:min-w-0"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
/** A view in `UiWindow`, shown while the window's value is its value */
import { computed, ref, watch } from 'vue'
import { useWindow } from './tabs'

const props = defineProps<{ value: string }>()

const windowContext = useWindow()
const active = computed(() => windowContext?.value.value === props.value)
const keepMounted = computed(() => windowContext?.keepMounted() ?? false)

// Kept mounted only once it has been shown, like a lazy v-window-item
const mounted = ref(active.value)
watch(active, (isActive) => {
  if (isActive) mounted.value = true
})
</script>
