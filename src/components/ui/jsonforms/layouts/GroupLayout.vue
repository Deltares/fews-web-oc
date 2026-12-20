<template>
  <GroupFrame
    v-if="layout.visible"
    :label="layout.label"
    :disabled="!layout.enabled"
  >
    <DispatchRenderer
      v-for="(element, index) in layout.uischema.elements"
      :key="`${layout.path}-${index}`"
      :schema="layout.schema"
      :uischema="element"
      :path="layout.path"
      :enabled="layout.enabled"
      :renderers="layout.renderers"
      :cells="layout.cells"
    />
  </GroupFrame>
</template>

<script setup lang="ts">
/**
 * A group: its elements below each other in a fieldset with the label as
 * legend. A rule that disables the group disables all of its elements.
 */
import type { Layout } from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonFormsLayout,
  type LayoutProps,
} from '@jsonforms/vue'
import GroupFrame from './GroupFrame.vue'

const props = defineProps(rendererProps<Layout>())

const { layout } = useJsonFormsLayout(props as LayoutProps)
</script>
