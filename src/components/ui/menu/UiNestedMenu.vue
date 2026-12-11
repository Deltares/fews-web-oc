<template>
  <Menu v-model:open="open" @action="onAction">
    <MenuTrigger v-if="$slots.activator">
      <template #render="{ props: triggerProps }">
        <slot name="activator" :props="triggerProps" />
      </template>
    </MenuTrigger>
    <UiMenuTrigger v-else :variant="variant">
      <UiIcon v-if="icon" :name="icon" />
      {{ label }}
      <UiIcon name="mdi-menu-down" size="sm" />
    </UiMenuTrigger>
    <UiMenuContent>
      <UiNestedMenuItems :items="items" />
    </UiMenuContent>
  </Menu>
</template>

<script setup lang="ts">
/**
 * A menu built from a tree of items, e.g. the `ColumnItem`s of
 * HierarchicalMenu: entries with `children` open a submenu (hover, click,
 * the arrow keys or a tap), links follow their `href` or router `to`. The
 * chosen item is emitted as `select`.
 */
import { Menu, MenuTrigger } from '@ui-sdk/vue/menu'
import UiIcon from '../icon/UiIcon.vue'
import UiMenuContent from './UiMenuContent.vue'
import UiMenuTrigger from './UiMenuTrigger.vue'
import UiNestedMenuItems from './UiNestedMenuItems.vue'
import { findMenuNode, type UiMenuNode } from './nested'
import type { UiButtonVariant } from '../button/variants'

const props = withDefaults(
  defineProps<{
    items: UiMenuNode[]
    /** Text of the default trigger; use the `activator` slot for another */
    label?: string
    icon?: string
    variant?: UiButtonVariant
  }>(),
  { label: undefined, icon: undefined, variant: 'text' },
)

const emit = defineEmits<{ select: [item: UiMenuNode] }>()

const open = defineModel<boolean>('open', { default: false })

function onAction(value: string) {
  const item = findMenuNode(props.items, value)
  if (item) emit('select', item)
}
</script>
