<template>
  <TabsTab
    :value="value"
    :disabled="disabled"
    data-name="ui-tab"
    :class="tabClasses(stacked, tabs?.align() === 'stretch')"
  >
    <UiIcon v-if="icon" :name="icon" />
    <span
      ><slot>{{ label }}</slot></span
    >
  </TabsTab>
</template>

<script setup lang="ts">
/** A tab in `UiTabs`; give its `UiTabPanel` the same value */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { TabsTab } from '@ui-sdk/vue/tabs'
import UiIcon from '../icon/UiIcon.vue'
import { tabClasses, useTabs } from './tabs'

const props = defineProps<{
  value: string
  label?: string
  icon?: string
  disabled?: boolean
}>()

const tabs = useTabs()
const stacked = computed(() => tabs?.stacked() ?? false)

let unregister: (() => void) | undefined
onMounted(() => {
  unregister = tabs?.register({
    value: () => props.value,
    disabled: () => props.disabled,
  })
})
onBeforeUnmount(() => unregister?.())
</script>
