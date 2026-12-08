<template>
  <i
    data-name="ui-icon"
    :data-icon="icon.type"
    :class="[baseClasses, sizeClass, colorClass, glyphClass]"
    :style="sizeStyle"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <img
      v-if="src"
      :src="src"
      alt=""
      class="tw:size-full tw:object-contain"
      draggable="false"
    />
  </i>
</template>

<script setup lang="ts">
/**
 * An icon: a glyph of the MDI webfont (`mdi-close`) or an icon from the FEWS
 * PI webservice icons resources (`fews:spatial.png`). Decorative by default
 * (aria-hidden); with a `label` it is an image with that name.
 *
 * The glyph is drawn in currentColor, so it follows the text colour; `color`
 * picks a token instead. The size follows the density tokens
 * (--ui-icon-size*), or is fixed with a number (px) or a CSS length.
 */
import { computed } from 'vue'
import { parseIconName } from '@/lib/icons'
import { getResourcesIconsUrl } from '@/lib/fews-config'
import {
  iconBaseClasses,
  iconColorClasses,
  iconSize,
  type UiIconColor,
  type UiIconSize,
} from './icon'

const props = withDefaults(
  defineProps<{
    /** `mdi-<name>` or `fews:<resource>`; empty or unknown names render an empty box of the same size */
    name?: string | null
    /** `sm`, `md` (default) or `lg` follow the density; a number is px, a string a CSS length; `inherit` leaves the font size alone */
    size?: UiIconSize
    /** A colour token; without it the icon has the colour of the text */
    color?: UiIconColor
    /** Accessible name; makes the icon an image (role="img") instead of decorative */
    label?: string
  }>(),
  { name: undefined, size: 'md', color: undefined, label: undefined },
)

const baseClasses = iconBaseClasses
const icon = computed(() => parseIconName(props.name))
const glyphClass = computed(() =>
  icon.value.type === 'mdi' ? `mdi ${icon.value.glyph}` : undefined,
)
const src = computed(() => {
  if (icon.value.type !== 'resource') return undefined
  try {
    return getResourcesIconsUrl(icon.value.resource)
  } catch {
    // No webservices URL configured (yet): an empty box, like unknown names
    return undefined
  }
})
const sizing = computed(() => iconSize(props.size))
const sizeClass = computed(() => sizing.value.class)
const sizeStyle = computed(() => sizing.value.style)
const colorClass = computed(() =>
  props.color ? iconColorClasses[props.color] : undefined,
)
</script>
