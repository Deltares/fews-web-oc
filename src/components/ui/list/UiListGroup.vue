<template>
  <component :is="itemTag" data-name="ui-list-group" :style="indentStyle">
    <Collapsible v-model:open="open" :disabled="disabled">
      <CollapsibleTrigger
        data-list-action=""
        :data-disabled="disabled ? '' : undefined"
        :aria-disabled="disabled ? 'true' : undefined"
        :class="[listRowClasses, listActionClasses]"
      >
        <slot name="prepend">
          <UiIcon v-if="prependIcon" :name="prependIcon" class="tw:shrink-0" />
        </slot>
        <span :class="listTextClasses">
          <slot name="title">
            <span :class="listTitleClasses">{{ title }}</span>
          </slot>
          <span v-if="subtitle" :class="listSubtitleClasses">{{
            subtitle
          }}</span>
        </span>
        <UiIcon
          name="mdi-chevron-down"
          class="tw:shrink-0 tw:transition-transform tw:duration-150 tw:motion-reduce:transition-none"
          :class="open && 'tw:rotate-180'"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <ul :class="listClasses">
          <slot />
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  </component>
</template>

<script setup lang="ts">
/**
 * A UiListItem that shows and hides the items below it: the items in its
 * default slot are indented one level. The trigger is a button with
 * aria-expanded; in a `nav` UiList it takes part in the roving focus.
 */
import { computed, type StyleValue } from 'vue'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import UiIcon from '../icon/UiIcon.vue'
import {
  listActionClasses,
  listClasses,
  listIndent,
  listRowClasses,
  listSubtitleClasses,
  listTextClasses,
  listTitleClasses,
} from './classes'
import {
  provideListItemTag,
  provideListLevel,
  useListItemTag,
  useListLevel,
} from './list'

withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    prependIcon?: string
    disabled?: boolean
  }>(),
  {
    title: undefined,
    subtitle: undefined,
    prependIcon: undefined,
    disabled: false,
  },
)

const open = defineModel<boolean>('open', { default: false })

const level = useListLevel()
const itemTag = useListItemTag()
provideListItemTag('li')
provideListLevel(computed(() => level.value + 1))

const indentStyle = computed<StyleValue>(() =>
  level.value > 0 ? { '--ui-list-indent': listIndent(level.value) } : {},
)
</script>
