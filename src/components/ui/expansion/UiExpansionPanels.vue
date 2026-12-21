<template>
  <Accordion
    v-model:value="open"
    :multiple="multiple"
    :collapsible="collapsible"
    :disabled="disabled"
    :keep-mounted="keepMounted"
    data-name="ui-expansion-panels"
    :class="expansionPanelsClasses"
  >
    <slot />
  </Accordion>
</template>

<script setup lang="ts">
/**
 * Sections that open and close, in place of `v-expansion-panels` with
 * `variant="accordion"`: the ui-sdk.dev Accordion. The v-model is the value
 * of the open `UiExpansionPanel`, or null; with `multiple` it is an array of
 * values.
 *
 * Each title is a button in a heading. Tab moves between them and Enter or
 * Space opens one; there are no arrow keys, as the APG pattern no longer
 * has them.
 */
import { computed } from 'vue'
import { Accordion } from '@ui-sdk/vue/accordion'
import { selectionValue, type UiSelection } from '../list/listbox'
import { expansionPanelsClasses, openPanels } from './expansion'

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** Whether the open panel of a single accordion can be closed */
    collapsible?: boolean
    disabled?: boolean
    /** Keep closed panels in the page to preserve their state */
    keepMounted?: boolean
  }>(),
  {
    multiple: false,
    collapsible: true,
    disabled: false,
    keepMounted: false,
  },
)

const model = defineModel<UiSelection>({ default: null })

const open = computed({
  get: () => openPanels(model.value),
  set: (values: string[]) => {
    model.value = selectionValue(values, props.multiple)
  },
})
</script>
