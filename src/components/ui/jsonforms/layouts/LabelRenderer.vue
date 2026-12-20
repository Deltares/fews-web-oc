<template>
  <p
    v-if="label.visible && label.text"
    data-name="jsonforms-label"
    class="tw:m-0 tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-on-surface)"
  >
    {{ label.text }}
  </p>
</template>

<script setup lang="ts">
/** A Label element: a line of text */
import type { LabelElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsLabel,
  type RendererProps,
} from '@jsonforms/vue'

const props = defineProps(rendererProps<LabelElement>())

const { label } = useJsonFormsLabel(props as RendererProps<LabelElement>)
</script>
