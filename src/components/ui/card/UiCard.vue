<template>
  <component
    :is="tag"
    data-name="ui-card"
    :aria-busy="loading ? 'true' : undefined"
    :class="cardClasses(variant)"
  >
    <UiProgressLinear
      v-if="loading"
      class="tw:absolute tw:inset-x-0 tw:top-0 tw:z-[1]"
      :height="3"
    />
    <div v-if="hasHeader" data-name="ui-card-item" :class="cardItemClasses">
      <slot name="prepend">
        <UiIcon v-if="prependIcon" :name="prependIcon" class="tw:shrink-0" />
      </slot>
      <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
        <UiCardTitle v-if="title || $slots.title" :tag="titleTag">
          <slot name="title">{{ title }}</slot>
        </UiCardTitle>
        <UiCardSubtitle v-if="subtitle || $slots.subtitle">
          <slot name="subtitle">{{ subtitle }}</slot>
        </UiCardSubtitle>
      </div>
      <slot name="append" />
    </div>
    <UiCardText v-if="text">{{ text }}</UiCardText>
    <slot />
    <UiCardActions v-if="$slots.actions">
      <slot name="actions" />
    </UiCardActions>
  </component>
</template>

<script setup lang="ts">
/**
 * A card, in place of `v-card`: a surface with an optional header (`title`,
 * `subtitle`, `prependIcon` or their slots), `text`, content and
 * `#actions`. Compose freely with `UiCardTitle`, `UiCardSubtitle`,
 * `UiCardText` and `UiCardActions` in the default slot instead.
 *
 * A card is not a button or link: for a card that opens something, put a
 * `UiButton` or `RouterLink` in it, or wrap the card in one. `loading`
 * shows a bar at the top and sets aria-busy.
 */
import { computed, useSlots } from 'vue'
import UiIcon from '../icon/UiIcon.vue'
import UiProgressLinear from '../progress/UiProgressLinear.vue'
import UiCardActions from './UiCardActions.vue'
import UiCardSubtitle from './UiCardSubtitle.vue'
import UiCardText from './UiCardText.vue'
import UiCardTitle from './UiCardTitle.vue'
import { cardClasses, cardItemClasses, type UiCardVariant } from './classes'

const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    text?: string
    prependIcon?: string
    variant?: UiCardVariant
    loading?: boolean
    tag?: string
    /** The element of the title, e.g. `h2` to make it a heading */
    titleTag?: string
  }>(),
  {
    title: undefined,
    subtitle: undefined,
    text: undefined,
    prependIcon: undefined,
    variant: 'elevated',
    loading: false,
    tag: 'div',
    titleTag: 'div',
  },
)

const slots = useSlots()
const hasHeader = computed(
  () =>
    !!(
      props.title ||
      props.subtitle ||
      props.prependIcon ||
      slots.title ||
      slots.subtitle ||
      slots.prepend ||
      slots.append
    ),
)
</script>
