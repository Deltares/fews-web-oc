<template>
  <Tabs
    :value="model ?? undefined"
    @update:value="model = $event"
    :orientation="orientation"
    :activation="activation"
    :loop="loop"
    :controller="controller"
    data-name="ui-tabs"
    :class="
      orientation === 'vertical'
        ? 'tw:flex tw:min-h-0 tw:gap-(--ui-control-gap)'
        : 'tw:flex tw:min-w-0 tw:flex-col'
    "
  >
    <TabsList :aria-label="label" :class="tabsListClasses(align)">
      <slot name="tabs">
        <UiTab
          v-for="item in items"
          :key="item.value"
          :value="item.value"
          :label="item.label"
          :icon="item.icon"
          :disabled="item.disabled"
        />
      </slot>
      <TabsIndicator :class="tabsIndicatorClasses" />
    </TabsList>
    <slot />
  </Tabs>
</template>

<script setup lang="ts">
/**
 * Tabs, in place of `v-tabs` with `v-window` or `v-tabs-window` below:
 * the ui-sdk.dev Tabs. Give the tabs as `items`, or as `UiTab`s in the
 * `#tabs` slot, and a `UiTabPanel` with the same value for each in the
 * default slot. The arrow keys move between the tabs and select them
 * (`activation="manual"`: Enter or Space selects); a tab and its panel are
 * linked with aria-controls and aria-labelledby.
 *
 * `stacked` puts icons above the text, like Vuetify's `stacked` tabs on
 * phones.
 */
import { nextTick, watch } from 'vue'
import {
  Tabs,
  TabsIndicator,
  TabsList,
  type TabsController,
} from '@ui-sdk/vue/tabs'
import UiTab from './UiTab.vue'
import {
  provideTabs,
  type RegisteredTab,
  tabsIndicatorClasses,
  tabsListClasses,
  type UiTabItem,
  type UiTabsAlign,
} from './tabs'

const props = withDefaults(
  defineProps<{
    /** The accessible name of the list of tabs */
    label: string
    items?: UiTabItem[]
    orientation?: 'horizontal' | 'vertical'
    activation?: 'automatic' | 'manual'
    loop?: boolean
    align?: UiTabsAlign
    stacked?: boolean
    controller?: TabsController
  }>(),
  {
    items: () => [],
    orientation: 'horizontal',
    activation: 'automatic',
    loop: true,
    align: 'start',
    stacked: false,
    controller: undefined,
  },
)

const model = defineModel<string | null>({ default: null })

// Without a value, ui-sdk selects the first enabled tab but emits nothing;
// write it back so a v-model shared with a UiWindow shows the same item,
// like Vuetify's mandatory tabs.
const registered: RegisteredTab[] = []

function selectFirst() {
  if (model.value !== null) return
  const first = registered.find((tab) => !tab.disabled())
  if (first) model.value = first.value()
}

watch(model, (value) => {
  if (value === null) nextTick(selectFirst)
})

provideTabs({
  stacked: () => props.stacked,
  align: () => props.align,
  register(tab) {
    registered.push(tab)
    nextTick(selectFirst)
    return () => registered.splice(registered.indexOf(tab), 1)
  },
})
</script>
