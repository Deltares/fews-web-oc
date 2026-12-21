<template>
  <component :is="tag" data-name="ui-card-title" :class="cardTitleClasses">
    <slot />
  </component>
</template>

<script setup lang="ts">
/** The title of a `UiCard`; `tag="h2"` (or another level) for a heading */
import { cardTitleClasses } from './classes'

withDefaults(defineProps<{ tag?: string }>(), { tag: 'div' })
</script>
