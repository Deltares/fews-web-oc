<template>
  <div
    v-if="layout.visible"
    data-name="jsonforms-vertical-layout"
    class="tw:flex tw:min-w-0 tw:flex-col tw:gap-3"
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
  </div>
</template>

<script setup lang="ts">
/**
 * Its elements below each other. Also renders a Category and any other
 * element with `elements` that has no renderer of its own.
 */
import type { Layout } from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonFormsLayout,
  type LayoutProps,
} from '@jsonforms/vue'

const props = defineProps(rendererProps<Layout>())

const { layout } = useJsonFormsLayout(props as LayoutProps)
</script>
