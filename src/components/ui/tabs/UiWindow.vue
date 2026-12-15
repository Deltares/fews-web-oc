<template>
  <div data-name="ui-window" class="tw:relative tw:min-h-0 tw:min-w-0">
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * Shows the `UiWindowItem` whose value is the v-model, in place of
 * `v-window` without arrows or transitions. Unlike `UiTabs` it has no
 * roles: it switches views that something else selects, like a toggle group
 * or the route. Use `UiTabs` when there are tabs.
 */
import { toRef } from 'vue'
import { provideWindow } from './tabs'

const props = withDefaults(
  defineProps<{
    /** Keep hidden items in the page to preserve their state */
    keepMounted?: boolean
  }>(),
  { keepMounted: false },
)

const model = defineModel<string | null>({ default: null })

provideWindow({
  value: toRef(() => model.value),
  keepMounted: () => props.keepMounted,
})
</script>
