<template>
  <Toolbar
    data-name="ui-toolbar-items"
    :aria-label="label"
    :orientation="orientation"
    :loop="loop"
    :disabled="disabled"
    :controller="controller"
    :class="toolbarItemsClasses"
  >
    <slot />
  </Toolbar>
</template>

<script setup lang="ts">
/**
 * A set of controls that is one tab stop, in place of `v-toolbar-items`:
 * the ui-sdk.dev Toolbar (`role="toolbar"`). The arrow keys, Home and End
 * move between its `UiToolbarButton`s, toggle groups and `UiToolbarInput`s.
 * `vertical` for a column, like the tools beside a panel.
 */
import { Toolbar, type ToolbarController } from '@ui-sdk/vue/toolbar'
import { toolbarItemsClasses } from './classes'

withDefaults(
  defineProps<{
    /** The accessible name of the toolbar */
    label: string
    orientation?: 'horizontal' | 'vertical'
    loop?: boolean
    disabled?: boolean
    controller?: ToolbarController
  }>(),
  {
    orientation: 'horizontal',
    loop: false,
    disabled: false,
    controller: undefined,
  },
)
</script>
