<template>
  <li
    data-name="ui-list-subheader"
    role="presentation"
    :class="listSubheaderClasses"
  >
    <slot>{{ title }}</slot>
  </li>
</template>

<script setup lang="ts">
/** A heading above a run of items in a UiList */
import { listSubheaderClasses } from './classes'

defineProps<{ title?: string }>()
</script>
