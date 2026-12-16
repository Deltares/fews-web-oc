<template>
  <TabsPanel
    :value="value"
    :keep-mounted="keepMounted"
    data-name="ui-tab-panel"
    :class="tabPanelClasses"
  >
    <slot />
  </TabsPanel>
</template>

<script setup lang="ts">
/**
 * The panel of the `UiTab` with the same value. It unmounts when another tab
 * is selected; `keepMounted` keeps it, hidden, to preserve its state.
 */
import { TabsPanel } from '@ui-sdk/vue/tabs'
import { tabPanelClasses } from './tabs'

withDefaults(
  defineProps<{
    value: string
    keepMounted?: boolean
  }>(),
  { keepMounted: false },
)
</script>
