<template>
  <!-- Only below the top level, which has no title -->
  <Transition name="column-menu--toolbar">
    <UiToolbar
      v-if="currentLevel > 0"
      class="column-menu--toolbar"
      data-testid="column-menu--toolbar"
    >
      <UiList class="column-menu--title">
        <UiListItem @click="onTitleClick">
          <template #prepend>
            <UiIcon
              name="mdi-arrow-left"
              size="1.5em"
              class="tw:shrink-0 tw:rtl:-scale-x-100"
            />
          </template>
          <slot
            name="menu-title"
            :text="currentParent?.name"
            :depth="currentLevel"
          >
            <span class="tw:truncate">{{ currentParent?.name }}</span>
          </slot>
        </UiListItem>
      </UiList>
    </UiToolbar>
  </Transition>
  <div
    ref="levels"
    class="column-menu--window"
    data-testid="column-menu--window"
  >
    <Transition :name="transitionName">
      <div
        v-if="currentParent"
        :key="currentParent.id"
        class="column-menu--pane"
        data-testid="column-menu--window-item"
      >
        <UiVirtualList
          ref="list"
          :items="currentParent.children ?? []"
          item-key="id"
          height="100%"
          :item-height="40"
          nav
          :aria-label="currentParent.name"
        >
          <template #default="{ item: child }">
            <UiListItem
              v-if="child.children?.length"
              :active="isActive(child)"
              data-testid="column-menu--item"
              @click="(event: MouseEvent) => onItemClick(event, child)"
            >
              <template #prepend>
                <ColumnItemIcon :item="child" />
              </template>
              <span class="tw:truncate">{{ child.name }}</span>
              <template #append>
                <ThresholdCount :count="child.thresholdCount" />
                <UiIcon
                  name="mdi-chevron-right"
                  size="1.5em"
                  class="tw:rtl:-scale-x-100"
                />
              </template>
            </UiListItem>
            <!-- LeafNode with external url-->
            <UiListItem
              v-else-if="child.href"
              :href="child.href"
              target="_blank"
              :active="isActive(child)"
              data-testid="column-menu--item"
            >
              <template #prepend>
                <ColumnItemIcon :item="child" leaf />
              </template>
              <span class="tw:truncate">{{ child.name }}</span>
              <template #append>
                <ThresholdCount :count="child.thresholdCount" />
                <UiIcon name="mdi-open-in-new" size="1em" />
              </template>
            </UiListItem>
            <!-- LeafNode -->
            <UiListItem
              v-else
              :to="child.to"
              :active="isActive(child)"
              data-testid="column-menu--item"
            >
              <template #prepend>
                <ColumnItemIcon :item="child" leaf />
              </template>
              <span class="tw:truncate">{{ child.name }}</span>
              <template #append>
                <ThresholdCount :count="child.thresholdCount" />
                <UiIcon
                  v-if="child.appendIcon"
                  :name="child.appendIcon"
                  size="1.5em"
                />
              </template>
            </UiListItem>
          </template>
        </UiVirtualList>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { UiList, UiListItem } from '@/components/ui/list'
import { UiVirtualList } from '@/components/ui/virtual'
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { ColumnItem } from './ColumnItem'
import ThresholdCount from './ThresholdCount.vue'
import ColumnItemIcon from '@/components/general/ColumnItemIcon.vue'
import { useMenuItemsStack } from '../../services/useMenuItemsStack'

interface Props {
  items?: ColumnItem[]
}

const props = withDefaults(defineProps<Props>(), {
  items: () => {
    return []
  },
})

const emit = defineEmits(['click'])

const open = defineModel<string[]>('open', { default: () => [] })
const active = defineModel<string>('active', { default: '' })

const stack = useMenuItemsStack(
  () => props.items,
  () => active.value,
)

const currentParent = computed((): ColumnItem | undefined => {
  const s = stack.value
  return s.length > 0 ? s[s.length - 1] : undefined
})

const currentLevel = computed((): number => {
  const s = stack.value
  return s.length - 1
})

// The level that is currently on screen. It only updates after rendering, so
// during a render it still holds the previous level, which gives the direction.
const renderedLevel = ref(currentLevel.value)
watch(currentLevel, (level) => (renderedLevel.value = level), {
  flush: 'post',
})
const transitionName = computed(() =>
  currentLevel.value >= renderedLevel.value
    ? 'column-menu--forward'
    : 'column-menu--back',
)

// The active item; links are also active on their own route
function isActive(child: ColumnItem): boolean | undefined {
  return child.id === active.value ? true : undefined
}

// Set when navigating back, the stack is restored to this once the stack has
// been rebuilt because the active item was cleared.
let restoreStack: ColumnItem[] | undefined

watch(
  stack,
  () => {
    if (restoreStack) {
      const target = restoreStack
      restoreStack = undefined
      stack.value = target
      return
    }
    // When the active item is a leaf, show its parent level with the leaf
    // highlighted, instead of an empty level for the leaf itself.
    const last = stack.value.at(-1)
    if (stack.value.length > 1 && !last?.children?.length) stack.value.pop()
    open.value = stack.value.map((item: ColumnItem) => item.id)
  },
  { immediate: true },
)

const levels = useTemplateRef<HTMLElement>('levels')
const list = useTemplateRef('list')

function contains(item: ColumnItem, id: string): boolean {
  return (
    item.id === id ||
    (item.children?.some((child) => contains(child, id)) ?? false)
  )
}

// The row with the focus goes with its level, so the keyboard focus is put on
// the next one. Not for a mouse, or when the focus is somewhere else.
watch(
  () => currentParent.value?.id,
  (_, previousId) => {
    const focused = document.activeElement
    if (!focused?.matches(':focus-visible')) return
    const bar = focused.closest('.column-menu--toolbar')
    if (bar) {
      // The back button stays while there is a level to go back to
      if (currentLevel.value > 0) return
      if (bar.parentElement !== levels.value?.parentElement) return
    } else if (!levels.value?.contains(focused)) {
      return
    }
    const children = currentParent.value?.children ?? []
    // Back: the item that was come from. Otherwise the active item, or the first
    let index = children.findIndex((child) => contains(child, previousId ?? ''))
    if (index < 0) index = children.findIndex((child) => isActive(child))
    // The level slides in, so the focus may not scroll to it
    void list.value?.focusRow(Math.max(index, 0), { preventScroll: true })
  },
  // After the new level is rendered, while the old one still slides out
  { flush: 'post' },
)

function onTitleClick(): void {
  const parentStack = stack.value.slice(0, -1)
  if (parentStack.length === 0) return

  if (active.value === '') {
    stack.value = parentStack
    return
  }

  // Clearing the active item rebuilds the stack from the root, so restore the
  // parent level as part of that rebuild, before anything is rendered.
  restoreStack = parentStack
  active.value = ''
}

function onItemClick(event: MouseEvent, item: ColumnItem): void {
  const s = stack.value
  if (item.children?.length) {
    event.preventDefault()
    s.push(item)
    emit('click', event, item)
  } else {
    active.value = item.id
  }
}
</script>

<style scoped>
.column-menu--toolbar {
  flex: none;
  width: 100%;
}

/* It grows and shrinks while the levels slide, so these do not jump */
.column-menu--toolbar-enter-active,
.column-menu--toolbar-leave-active {
  overflow: hidden;
  transition:
    height 0.3s cubic-bezier(0.25, 0.8, 0.5, 1),
    min-height 0.3s cubic-bezier(0.25, 0.8, 0.5, 1);
}

.column-menu--toolbar-enter-from,
.column-menu--toolbar-leave-to {
  height: 0;
  min-height: 0;
}

.column-menu--toolbar-enter-to,
.column-menu--toolbar-leave-from {
  height: var(--ui-toolbar-height);
}

.column-menu--title {
  flex: 1 1 auto;
  min-width: 0;
}

/* Give the virtual scrollers a bounded height to scroll in. */
.column-menu--window {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

/* Both levels are laid out on top of each other and slide by exactly their own
   width, so the leaving and entering level border each other. */
.column-menu--pane {
  position: absolute;
  inset: 0;
}

.column-menu--forward-enter-active,
.column-menu--forward-leave-active,
.column-menu--back-enter-active,
.column-menu--back-leave-active {
  transition: transform 0.3s cubic-bezier(0.25, 0.8, 0.5, 1);
}

.column-menu--forward-enter-from,
.column-menu--back-leave-to {
  transform: translateX(100%);
}

.column-menu--forward-leave-to,
.column-menu--back-enter-from {
  transform: translateX(-100%);
}

/* Right to left, levels slide the other way */
.column-menu--forward-enter-from:dir(rtl),
.column-menu--back-leave-to:dir(rtl) {
  transform: translateX(-100%);
}

.column-menu--forward-leave-to:dir(rtl),
.column-menu--back-enter-from:dir(rtl) {
  transform: translateX(100%);
}

@media (prefers-reduced-motion: reduce) {
  .column-menu--toolbar-enter-active,
  .column-menu--toolbar-leave-active,
  .column-menu--forward-enter-active,
  .column-menu--forward-leave-active,
  .column-menu--back-enter-active,
  .column-menu--back-leave-active {
    transition-duration: 0s;
  }
}
</style>
