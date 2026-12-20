<template>
  <fieldset
    :disabled="disabled"
    :data-depth="depth"
    data-name="jsonforms-group"
    :class="groupClasses(depth)"
  >
    <legend v-if="label" class="tw:p-0 tw:px-1">
      <component
        :is="groupHeadingTag(depth)"
        :class="groupLegendClasses(depth)"
      >
        {{ label }}
      </component>
    </legend>
    <slot />
  </fieldset>
</template>

<script setup lang="ts">
/**
 * The fieldset of a group or a nested object. Its depth (from provide and
 * inject) sets the heading level and the look: a frame, a rule at the start,
 * then only an indent from depth 3.
 */
import {
  groupClasses,
  groupHeadingTag,
  groupLegendClasses,
  useGroupDepth,
} from '../layout'

withDefaults(defineProps<{ label?: string; disabled?: boolean }>(), {
  label: undefined,
  disabled: false,
})

const depth = useGroupDepth()
</script>
