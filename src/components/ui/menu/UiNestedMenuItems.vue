<template>
  <template v-for="item in items" :key="item.id">
    <MenuSub v-if="item.children?.length">
      <UiMenuSubTrigger :disabled="item.disabled">
        <span class="tw:flex tw:items-center tw:gap-(--ui-control-gap)">
          <UiIcon v-if="item.icon" :name="item.icon" />
          {{ item.name }}
        </span>
      </UiMenuSubTrigger>
      <UiMenuSubContent>
        <UiNestedMenuItems :items="item.children" />
      </UiMenuSubContent>
    </MenuSub>
    <MenuItem
      v-else-if="linkOf(item)"
      :value="item.id"
      :disabled="item.disabled"
      :class="menuItemClasses"
    >
      <template #render="{ props: itemProps }">
        <a
          v-bind="itemProps"
          :class="linkClasses"
          :href="item.disabled ? undefined : linkOf(item)"
          :target="item.target"
          :rel="item.target === '_blank' ? 'noopener' : undefined"
          @click="navigate($event, item)"
        >
          <UiIcon v-if="item.icon" :name="item.icon" />
          <span class="tw:flex-1">{{ item.name }}</span>
          <UiIcon
            v-if="item.appendIcon"
            :name="item.appendIcon"
            size="sm"
            color="muted"
          />
        </a>
      </template>
    </MenuItem>
    <MenuItem
      v-else
      :value="item.id"
      :disabled="item.disabled"
      :class="menuItemClasses"
    >
      <UiIcon v-if="item.icon" :name="item.icon" />
      <span class="tw:flex-1">{{ item.name }}</span>
      <UiIcon
        v-if="item.appendIcon"
        :name="item.appendIcon"
        size="sm"
        color="muted"
      />
    </MenuItem>
  </template>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { routerKey } from 'vue-router'
import { MenuItem, MenuSub } from '@ui-sdk/vue/menu'
import UiIcon from '../icon/UiIcon.vue'
import UiMenuSubContent from './UiMenuSubContent.vue'
import UiMenuSubTrigger from './UiMenuSubTrigger.vue'
import { menuItemClasses } from './classes'
import type { UiMenuNode } from './nested'

defineOptions({ name: 'UiNestedMenuItems' })

defineProps<{ items: UiMenuNode[] }>()

const router = inject(routerKey, null)

const linkClasses = `${menuItemClasses} tw:no-underline tw:text-inherit`

function linkOf(item: UiMenuNode): string | undefined {
  if (item.href) return item.href
  if (item.to && router) return router.resolve(item.to).href
  return undefined
}

// Router links navigate in the app, unless the user asks for a new tab
function navigate(event: MouseEvent, item: UiMenuNode) {
  if (item.disabled) {
    event.preventDefault()
    return
  }
  if (!item.to || !router || item.href || item.target) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (event.button !== 0) return
  event.preventDefault()
  void router.push(item.to)
}
</script>
