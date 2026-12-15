<template>
  <ToolbarSeparator
    data-name="ui-toolbar-separator"
    :class="toolbarSeparatorClasses"
  />
</template>

<script setup lang="ts">
/** A line between groups of `UiToolbarItems`, across the toolbar */
import { ToolbarSeparator } from '@ui-sdk/vue/toolbar'
import { toolbarSeparatorClasses } from './classes'
</script>
