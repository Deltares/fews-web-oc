<template>
  <AccordionItem
    :value="value"
    :disabled="disabled"
    data-name="ui-expansion-panel"
    :class="expansionPanelClasses"
  >
    <AccordionHeader>
      <template #render="{ props: headerProps }">
        <component
          :is="`h${headingLevel}`"
          v-bind="headerProps"
          :class="expansionHeaderClasses"
        >
          <AccordionTrigger :class="expansionTriggerClasses">
            <slot name="title">
              <UiIcon v-if="prependIcon" :name="prependIcon" />
              <span class="tw:min-w-0 tw:flex-1">{{ title }}</span>
            </slot>
            <UiIcon name="mdi-chevron-down" :class="expansionChevronClasses" />
          </AccordionTrigger>
        </component>
      </template>
    </AccordionHeader>
    <AccordionPanel :class="expansionPanelContentClasses">
      <div data-name="ui-expansion-panel-text" :class="expansionTextClasses">
        <slot>{{ text }}</slot>
      </div>
    </AccordionPanel>
  </AccordionItem>
</template>

<script setup lang="ts">
/**
 * A section of `UiExpansionPanels`, in place of `v-expansion-panel` with
 * its `v-expansion-panel-title` and `-text`. The title is in a heading of
 * `headingLevel`; pick the level that fits the page.
 */
import {
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/vue/accordion'
import UiIcon from '../icon/UiIcon.vue'
import {
  expansionChevronClasses,
  expansionHeaderClasses,
  expansionPanelClasses,
  expansionPanelContentClasses,
  expansionTextClasses,
  expansionTriggerClasses,
} from './expansion'

withDefaults(
  defineProps<{
    value?: string
    title?: string
    text?: string
    prependIcon?: string
    disabled?: boolean
    headingLevel?: 2 | 3 | 4 | 5 | 6
  }>(),
  {
    value: undefined,
    title: undefined,
    text: undefined,
    prependIcon: undefined,
    disabled: false,
    headingLevel: 3,
  },
)
</script>
