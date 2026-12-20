<template>
  <div
    v-if="layout.visible"
    data-name="jsonforms-horizontal-layout"
    class="tw:@container tw:min-w-0"
  >
    <div
      class="tw:grid tw:grid-cols-1 tw:items-start tw:gap-3 tw:@md:grid-cols-(--jsonforms-columns)"
      :style="{
        '--jsonforms-columns': `repeat(${columnCount}, minmax(0, 1fr))`,
      }"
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
  </div>
</template>

<script setup lang="ts">
/**
 * Its elements next to each other in equal columns. They stack when the
 * container (not the window) is narrower than 28rem, e.g. in the narrow
 * What-if panel.
 */
import type { Layout } from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonFormsLayout,
  type LayoutProps,
} from '@jsonforms/vue'
import { computed } from 'vue'

const props = defineProps(rendererProps<Layout>())

const { layout } = useJsonFormsLayout(props as LayoutProps)

const columnCount = computed(() =>
  Math.max(1, layout.value.uischema.elements.length),
)
</script>
