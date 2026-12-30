<template>
  <ToolbarButton
    :disabled="disabled"
    :focusable-when-disabled="focusableWhenDisabled"
    :aria-label="icon ? label : undefined"
    :title="icon && tooltip ? label : undefined"
    :data-active="active ? '' : undefined"
    :aria-current="active && current ? current : undefined"
    data-name="ui-toolbar-button"
    :class="buttonClasses(variant, { size, icon: !!icon })"
  >
    <UiIcon v-if="icon" :name="icon" :size="iconSize" />
    <template v-else>
      <UiIcon v-if="prependIcon" :name="prependIcon" :size="iconSize" />
      <slot>{{ label }}</slot>
      <UiIcon v-if="appendIcon" :name="appendIcon" :size="iconSize" />
    </template>
  </ToolbarButton>
</template>

<script setup lang="ts">
/**
 * A button in `UiToolbarItems`: one item of its roving focus. Give `icon`
 * for a button with only an icon; `label` is then its accessible name.
 * Otherwise the default slot, or `label`, is the text.
 *
 * To open a menu from the toolbar, render the menu trigger through the
 * `#render` slot of `UiToolbarButtonBase` (the ui-sdk.dev ToolbarButton);
 * a plain trigger inside would be a second tab stop.
 */
import { computed } from 'vue'
import { ToolbarButton } from '@ui-sdk/vue/toolbar'
import UiIcon from '../icon/UiIcon.vue'
import {
  buttonClasses,
  buttonIconSize,
  type UiButtonSize,
  type UiButtonVariant,
} from '../button/variants'

const props = withDefaults(
  defineProps<{
    label?: string
    icon?: string
    prependIcon?: string
    appendIcon?: string
    variant?: UiButtonVariant
    size?: UiButtonSize
    /** Shows the button as the current one, like the active route */
    active?: boolean
    /** The aria-current of an active button, e.g. `page` */
    current?: 'page' | 'step' | 'location' | 'true'
    disabled?: boolean
    /** A disabled button stays reachable with the arrow keys, as in the APG toolbar */
    focusableWhenDisabled?: boolean
    /** The label as a native tooltip of an icon button */
    tooltip?: boolean
  }>(),
  {
    label: undefined,
    icon: undefined,
    prependIcon: undefined,
    appendIcon: undefined,
    variant: 'text',
    size: 'md',
    active: false,
    current: undefined,
    disabled: false,
    focusableWhenDisabled: true,
    tooltip: true,
  },
)

const iconSize = computed(() => buttonIconSize(props.size))
</script>
