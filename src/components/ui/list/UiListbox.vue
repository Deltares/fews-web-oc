<template>
  <div
    v-if="virtual"
    :ref="bindScroller"
    data-name="ui-listbox-scroller"
    class="tw:relative tw:overflow-auto tw:overscroll-contain"
    :style="scrollerStyle"
  >
    <Listbox
      v-bind="{ ...$attrs, ...listboxProps }"
      :items="data"
      :keep-in-view="false"
      :class="listboxClasses"
      :style="{ height: `${size}px` }"
      @update:value="onValue"
      @highlight="onHighlight"
    >
      <UiListboxItem
        v-for="row in rows"
        :key="row.key"
        :ref="measure(row.index)"
        :data-index="row.index"
        :index="row.index"
        :value="options[row.index].value"
        :label="options[row.index].label"
        :subtitle="options[row.index].subtitle"
        :prepend-icon="options[row.index].icon"
        :disabled="options[row.index].disabled"
        :style="rowStyle(row.start)"
      >
        <template v-if="$slots.item" #default="{ state }">
          <slot name="item" :item="options[row.index]" :state="state" />
        </template>
      </UiListboxItem>
    </Listbox>
  </div>
  <Listbox
    v-else
    v-bind="{ ...$attrs, ...listboxProps }"
    :class="listboxClasses"
    @update:value="onValue"
  >
    <slot>
      <template v-for="(entry, i) in items" :key="entryKey(entry, i)">
        <ListboxSeparator
          v-if="'type' in entry && entry.type === 'separator'"
          :class="listSeparatorClasses"
        />
        <ListboxGroup
          v-else-if="'type' in entry && entry.type === 'group'"
          class="tw:flex tw:flex-col"
        >
          <ListboxGroupLabel v-if="entry.label" :class="listSubheaderClasses">
            {{ entry.label }}
          </ListboxGroupLabel>
          <UiListboxItem
            v-for="option in entry.items"
            :key="option.value"
            v-bind="optionProps(option)"
          >
            <template v-if="$slots.item" #default="{ state }">
              <slot name="item" :item="option" :state="state" />
            </template>
          </UiListboxItem>
        </ListboxGroup>
        <UiListboxItem
          v-else-if="isListboxOption(entry)"
          v-bind="optionProps(entry)"
        >
          <template v-if="$slots.item" #default="{ state }">
            <slot name="item" :item="entry" :state="state" />
          </template>
        </UiListboxItem>
      </template>
    </slot>
  </Listbox>
</template>

<script setup lang="ts">
/**
 * A list to pick one value from, or several with `multiple`, in place of a
 * v-list with selectable items and of v-item-group. One tab stop; the arrow
 * keys, Home, End and typing move the focus; Space and Enter select.
 *
 * Pass the options as `items`, with groups and separators, or as UiListboxItems
 * in the default slot. With `virtual` only the options in view are rendered,
 * for lists of thousands of locations or filters: then `items` must be flat
 * options and the list needs a `height` or `maxHeight`.
 */
import { computed, ref, toRef, type CSSProperties, type StyleValue } from 'vue'
import {
  Listbox,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxSeparator,
} from '@ui-sdk/vue/listbox'
import UiListboxItem from './UiListboxItem.vue'
import { listSeparatorClasses, listSubheaderClasses } from './classes'
import {
  isListboxOption,
  listboxOptions,
  provideListboxMultiple,
  type UiListboxEntry,
  type UiListboxOption,
} from './listbox'
import { cssLength, useVirtualizer } from '../virtual/useVirtualizer'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    items?: readonly UiListboxEntry[]
    multiple?: boolean
    /** `automatic`: moving the focus selects. Default manual with `multiple` */
    activation?: 'automatic' | 'manual'
    /** Pressing the selected option of a single listbox unselects it */
    deselectable?: boolean
    disabled?: boolean
    readOnly?: boolean
    /** Render only the options in view */
    virtual?: boolean
    /** The height of an option before it is measured, in px */
    itemHeight?: number
    height?: number | string
    maxHeight?: number | string
  }>(),
  {
    items: () => [],
    multiple: false,
    activation: undefined,
    deselectable: false,
    disabled: false,
    readOnly: false,
    virtual: false,
    itemHeight: 36,
    height: undefined,
    maxHeight: undefined,
  },
)

const model = defineModel<string | string[] | null>({ default: null })

defineSlots<{
  /** Options as UiListboxItems, in place of `items` */
  default?(): unknown
  /** The content of an option from `items` */
  item?(props: {
    item: UiListboxOption
    state: { selected: boolean; highlighted: boolean; disabled: boolean }
  }): unknown
}>()

provideListboxMultiple(toRef(props, 'multiple'))

const listboxClasses =
  'tw:relative tw:flex tw:flex-col tw:outline-none tw:text-(length:--ui-font-size)'

const listboxProps = computed(() => ({
  'data-name': 'ui-listbox',
  value: props.multiple
    ? Array.isArray(model.value)
      ? model.value
      : model.value === null
        ? []
        : [model.value]
    : Array.isArray(model.value)
      ? (model.value[0] ?? null)
      : model.value,
  multiple: props.multiple,
  activation: props.activation,
  deselectable: props.deselectable,
  disabled: props.disabled,
  readOnly: props.readOnly,
}))

function onValue(value: unknown) {
  model.value = value as string | string[] | null
}

function optionProps(option: UiListboxOption) {
  return {
    value: option.value,
    label: option.label,
    subtitle: option.subtitle,
    prependIcon: option.icon,
    disabled: option.disabled,
  }
}

function entryKey(entry: UiListboxEntry, index: number): string {
  if (isListboxOption(entry)) return `option-${entry.value}`
  if (entry.type === 'group') return `group-${entry.label ?? ''}-${index}`
  return `separator-${index}`
}

// Virtualized
const options = computed(() => listboxOptions(props.items))
const data = computed(() =>
  options.value.map(({ value, label, disabled, keywords }) => ({
    value,
    label,
    disabled,
    keywords,
  })),
)
const highlighted = ref(-1)

const { bindScroller, rows, size, measure, scrollToIndex } = useVirtualizer({
  count: () => (props.virtual ? options.value.length : 0),
  estimate: () => props.itemHeight,
  key: (index) => options.value[index]?.value ?? String(index),
  keep: () => (highlighted.value >= 0 ? [highlighted.value] : []),
  deps: options,
})

function onHighlight(_value: unknown, details: { index: number }) {
  highlighted.value = details.index
  if (details.index >= 0) scrollToIndex(details.index)
}

const scrollerStyle = computed<StyleValue>(() => ({
  height: cssLength(props.height),
  maxHeight: cssLength(props.maxHeight),
}))

function rowStyle(start: number): CSSProperties {
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    transform: `translateY(${start}px)`,
  }
}
</script>
