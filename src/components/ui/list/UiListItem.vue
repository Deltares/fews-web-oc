<template>
  <component
    :is="itemTag"
    data-name="ui-list-item"
    class="tw:flex"
    :style="indentStyle"
  >
    <component
      :is="to && RouterLink ? RouterLink : NoLink"
      v-slot="link"
      :to="to"
      :replace="replace"
      custom
    >
      <component
        :is="tag"
        v-bind="forwardedAttrs"
        :href="disabled ? undefined : (link?.href ?? href ?? plainHref)"
        :type="tag === 'button' ? 'button' : undefined"
        :disabled="tag === 'button' && disabled ? true : undefined"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-current="ariaCurrent(link)"
        :data-active="isActive(link) ? '' : undefined"
        :data-disabled="disabled ? '' : undefined"
        :data-list-action="interactive ? '' : undefined"
        :class="[listRowClasses, interactive && listActionClasses]"
        @click="onClick($event, link?.navigate)"
      >
        <slot name="prepend">
          <UiIcon v-if="prependIcon" :name="prependIcon" class="tw:shrink-0" />
        </slot>
        <span :class="listTextClasses">
          <slot>
            <span v-if="title" :class="listTitleClasses">{{ title }}</span>
          </slot>
          <slot name="subtitle">
            <span v-if="subtitle" :class="listSubtitleClasses">{{
              subtitle
            }}</span>
          </slot>
        </span>
        <slot name="append">
          <UiIcon v-if="appendIcon" :name="appendIcon" class="tw:shrink-0" />
        </slot>
      </component>
    </component>
  </component>
</template>

<script setup lang="ts">
/**
 * A row of a UiList: a title, a subtitle and icons or slots before and after.
 *
 * - With `to` it is a router link (`<a href>`): middle click and ctrl+click
 *   open a new tab, and it is active on its route (`exact` for the exact one).
 * - With `href` it is a plain link.
 * - With a click listener it is a button.
 * - Otherwise it is static text.
 *
 * Attributes and listeners go to the link or button, not the `<li>`.
 */
import {
  computed,
  useAttrs,
  type FunctionalComponent,
  type StyleValue,
} from 'vue'
import UiIcon from '../icon/UiIcon.vue'
import { useRouterLink, type UiRouteLocation } from '../router'
import {
  listActionClasses,
  listIndent,
  listRowClasses,
  listSubtitleClasses,
  listTextClasses,
  listTitleClasses,
} from './classes'
import { useListItemTag, useListLevel } from './list'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    prependIcon?: string
    appendIcon?: string
    /** A router location: the item is a link */
    to?: UiRouteLocation
    /** Replace the history entry instead of pushing one */
    replace?: boolean
    /** Active on the exact route only, not on its children */
    exact?: boolean
    /** A plain link, outside the router */
    href?: string
    /** Shown as active; links are active on their route without it */
    active?: boolean
    disabled?: boolean
  }>(),
  {
    title: undefined,
    subtitle: undefined,
    prependIcon: undefined,
    appendIcon: undefined,
    to: undefined,
    replace: false,
    exact: false,
    href: undefined,
    active: undefined,
    disabled: false,
  },
)

type LinkSlot = {
  href?: string
  navigate?: (event?: MouseEvent) => Promise<unknown>
  isActive?: boolean
  isExactActive?: boolean
}

// Stands in for RouterLink without `to`: renders the row as is
const NoLink: FunctionalComponent = (_, { slots }) => slots.default?.(null)
NoLink.inheritAttrs = false

const RouterLink = useRouterLink()
// Without a router, a path still works as a plain link
const plainHref = computed(() =>
  typeof props.to === 'string' ? props.to : props.to?.path,
)

const attrs = useAttrs()
const level = useListLevel()
const itemTag = useListItemTag()

// onClick is called by onClick() below, after the disabled check
const forwardedAttrs = computed(() => {
  const { onClick: _, ...rest } = attrs
  return rest
})

const tag = computed(() => {
  if (props.to || props.href) return 'a'
  if (attrs.onClick) return 'button'
  return 'div'
})
const interactive = computed(() => tag.value !== 'div')

const indentStyle = computed<StyleValue>(() =>
  level.value > 0 ? { '--ui-list-indent': listIndent(level.value) } : {},
)

function routeActive(link: LinkSlot | null): boolean {
  if (!props.to || !link) return false
  return props.exact ? !!link.isExactActive : !!link.isActive
}

function isActive(link: LinkSlot | null): boolean {
  return props.active ?? routeActive(link)
}

function ariaCurrent(link: LinkSlot | null) {
  if (props.to) return isActive(link) ? 'page' : undefined
  // A button that says it is pressed does not also say that it is current
  if (attrs['aria-pressed'] !== undefined) return undefined
  return props.active ? 'true' : undefined
}

function onClick(event: MouseEvent, navigate?: LinkSlot['navigate']) {
  if (props.disabled) {
    event.preventDefault()
    return
  }
  const listeners = attrs.onClick as
    | ((event: MouseEvent) => void)
    | ((event: MouseEvent) => void)[]
    | undefined
  for (const listener of [listeners ?? []].flat()) listener(event)
  // A click listener may cancel the navigation with preventDefault()
  if (navigate && !event.defaultPrevented) void navigate(event)
}
</script>
