<template>
  <ul ref="root" data-name="ui-list" :class="listClasses">
    <slot />
  </ul>
</template>

<script setup lang="ts">
/**
 * A list of UiListItems, UiListSubheaders and UiListGroups. Static lists are
 * plain markup. With `nav` the links and buttons in it are one tab stop and
 * the arrow keys, Home and End move between them (roving focus), like a
 * navigation drawer or a side panel of links.
 *
 * Lists to pick values from are UiListbox; long lists UiVirtualList.
 */
import { toRef, useTemplateRef } from 'vue'
import { listClasses } from './classes'
import { useListRovingFocus } from './roving'
import { provideListItemTag } from './list'

const props = withDefaults(
  defineProps<{
    /** Roving focus: one tab stop, arrow keys between the items */
    nav?: boolean
  }>(),
  { nav: false },
)

const root = useTemplateRef<HTMLElement>('root')
useListRovingFocus(root, toRef(props, 'nav'))
provideListItemTag('li')
</script>
