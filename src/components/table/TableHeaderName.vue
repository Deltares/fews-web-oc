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
    /** Whether this is the name the Tab key goes to */
    tabStop?: boolean
  }>(),
  { suffix: '', group: false, tabStop: false },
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
 * A group is as wide as its columns: its name does not make them wider. The
 * name is cut off when it does not fit, the unit stays.
 */
.table-header-name--group {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  color: var(--ui-on-surface);
  font-weight: 600;
  text-align: left;
}

.table-header-name--group .table-header-name__text {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.table-header-name__suffix {
  flex: none;
}
</style>
