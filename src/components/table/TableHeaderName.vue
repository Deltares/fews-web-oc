<template>
  <!--
    The name in a column header that is shorter than the name of the series,
    or can be cut off: the full name is its tooltip, on hover, on focus and
    on a press. The names of a header are one tab stop with the arrow keys.
  -->
  <UiTooltip
    :text="fullName"
    side="bottom"
    toggleable
    :type="group ? 'label' : 'description'"
  >
    <template #activator="{ props: tooltipProps }">
      <button
        v-bind="tooltipProps"
        type="button"
        class="table-header-name"
        :class="{
          'table-header-name--group': group,
          'table-header-name--lines': lineLength !== undefined,
        }"
        :style="nameStyle"
        :tabindex="tabStop ? 0 : -1"
        data-table-header-name
        @keydown="onKeydown"
        @focus="emit('focus')"
      >
        <!-- A long word may break after "_", "-", "." or "/": no character is added -->
        <span class="table-header-name__text"
          ><template v-for="(part, index) in parts" :key="index"
            ><wbr v-if="index" />{{ part }}</template
          ></span
        >
        <span v-if="suffix" class="table-header-name__suffix">{{
          suffix
        }}</span>
      </button>
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { getBreakParts } from '@/lib/table/headerLines'

const props = withDefaults(
  defineProps<{
    title: string
    /** Shown after the title and never cut off: the unit of a group */
    suffix?: string
    fullName: string
    /** The header of a group of columns, which can be narrower than its name */
    group?: boolean
    /**
     * For a group: the characters of its longest line when it takes two
     * lines. The group is at least that wide, so its name is never cut off.
     */
    minLength?: number
    /**
     * For a column: the characters of a line of a name that takes two lines.
     * What does not fit in them is cut off.
     */
    lineLength?: number
    /** Whether this is the name the Tab key goes to */
    tabStop?: boolean
  }>(),
  {
    suffix: '',
    group: false,
    minLength: undefined,
    lineLength: undefined,
    tabStop: false,
  },
)

const emit = defineEmits<{ focus: [] }>()

const parts = computed(() => getBreakParts(props.title))

const nameStyle = computed(() => {
  if (props.lineLength !== undefined) {
    return { width: `${props.lineLength + 1}ch` }
  }
  return props.minLength ? { minWidth: `${props.minLength + 1}ch` } : undefined
})

/** The name the key goes to; null for a key that does not move */
function getNextName(key: string, names: HTMLElement[], index: number) {
  switch (key) {
    case 'ArrowLeft':
      return names[index - 1]
    case 'ArrowRight':
      return names[index + 1]
    case 'Home':
      return names[0]
    case 'End':
      return names.at(-1)
    default:
      return null
  }
}

function onKeydown(event: KeyboardEvent) {
  if (!(event.target instanceof HTMLElement)) return
  const names = Array.from(
    event.target
      .closest('thead')
      ?.querySelectorAll<HTMLElement>('[data-table-header-name]') ?? [],
  )
  const next = getNextName(event.key, names, names.indexOf(event.target))
  if (next === null) return
  event.preventDefault()
  event.stopPropagation()
  next?.focus()
}
</script>

<style scoped>
.table-header-name {
  display: inline-flex;
  gap: 0.25em;
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--ui-radius-control);
  background: transparent;
  color: inherit;
  font: inherit;
  white-space: nowrap;
  cursor: default;
}

.table-header-name:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: var(--ui-ring-offset);
}

/*
 * A long name of a column: two lines of a set width, so the name does not
 * make the column wide. What does not fit is cut off and in the tooltip.
 */
.table-header-name--lines {
  display: -webkit-box;
  max-width: none;
  /* Room between the second line and the line of the colour of the series */
  padding-bottom: 2px;
  overflow: hidden;
  line-height: 1.2;
  text-align: right;
  white-space: normal;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

/*
 * A group is as wide as its columns: its name does not make them wider than
 * two lines of it need. The name breaks between words and is never cut off;
 * the unit stays in one piece.
 */
.table-header-name--group {
  display: block;
  flex: 1 1 0;
  width: 0;
  color: var(--ui-on-surface);
  font-weight: 600;
  line-height: 1.2;
  text-align: left;
  white-space: normal;
  /*
   * The width of the group is an estimate. A word that is wider breaks, so
   * a name is never drawn over the next group, whatever its characters.
   */
  overflow-wrap: anywhere;
}

/* One piece, unless it alone is wider than the group */
.table-header-name--group .table-header-name__suffix {
  display: inline-block;
  max-width: 100%;
  margin-left: 0.25em;
  vertical-align: bottom;
}
</style>
