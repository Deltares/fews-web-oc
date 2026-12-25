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
        :class="{ 'table-header-name--group': group }"
        :style="minLength ? { minWidth: `${minLength + 1}ch` } : undefined"
        :tabindex="tabStop ? 0 : -1"
        data-table-header-name
        @keydown="onKeydown"
        @focus="emit('focus')"
      >
        <span class="table-header-name__text">{{ title }}</span>
        <span v-if="suffix" class="table-header-name__suffix">{{
          suffix
        }}</span>
      </button>
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'

withDefaults(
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
    /** Whether this is the name the Tab key goes to */
    tabStop?: boolean
  }>(),
  { suffix: '', group: false, minLength: undefined, tabStop: false },
)

const emit = defineEmits<{ focus: [] }>()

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
}

.table-header-name--group .table-header-name__suffix {
  margin-left: 0.25em;
  white-space: nowrap;
}
</style>
