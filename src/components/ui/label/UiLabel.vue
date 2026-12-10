<template>
  <LabelPart
    :for="props.for"
    data-name="ui-label"
    class="tw:inline-block tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted)"
  >
    <slot />
  </LabelPart>
</template>

<script setup lang="ts">
// Renamed: Sonar's label rule (S6853) reads <Label> as a bare <label> and can't
// see the slot text or the control it wraps.
import { Label as LabelPart } from '@ui-sdk/vue/label'

// Without `for`, the label names the control it wraps.
const props = defineProps<{ for?: string }>()
</script>
