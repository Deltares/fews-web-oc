<template>
  <!--
    The header of the column of one series. A component of its own, so the
    table does not draw it again for every row that scrolls into view.
  -->
  <span
    class="table-column-header"
    :class="{ 'table-column-header--starts-group': startsGroup }"
  >
    <TableHeaderName
      v-if="hasFullName || lineLength !== undefined"
      :title="title"
      :full-name="fullName ?? title"
      :line-length="lineLength"
      :tab-stop="tabStop"
      @focus="emit('focus')"
    />
    <span v-else class="table-column-header__name">{{ title }}</span>
    <!--
      What is true of all of the column, such as where its values stop. The
      time is always shown; the word before it gives way in a narrow column
      and is in the tooltip.
    -->
    <UiTooltip
      v-for="note in notes"
      :key="note.id"
      :text="note.full"
      side="bottom"
      type="description"
    >
      <template #activator="{ props: tooltipProps }">
        <span
          v-bind="tooltipProps"
          class="table-column-header__note"
          :data-note="note.id"
        >
          <span v-if="note.word" class="table-column-header__note-word">{{
            note.word
          }}</span>
          <span class="table-column-header__note-text">{{ note.text }}</span>
        </span>
      </template>
    </UiTooltip>
    <!-- Not shown: keeps the column as wide as its longest value -->
    <span class="table-column-sizer" aria-hidden="true" :style="{ width }" />
  </span>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { getColumnNameLength } from '@/lib/table/headerLines'
import { computed } from 'vue'
import TableHeaderName from './TableHeaderName.vue'
import type { TableHeaderNote } from './tableHeaderNote'

const props = withDefaults(
  defineProps<{
    /** What the header shows: within a group what tells the series apart */
    title: string
    /** The name of the series with its unit; a tooltip when it is longer */
    fullName?: string
    /** The room for the longest value of the column, as a CSS width */
    width?: string
    /** The column is the first of a group, or the first after one */
    startsGroup?: boolean
    /** Short lines under the name, about all of the series */
    notes?: readonly TableHeaderNote[]
    /** Whether its name is the one the Tab key goes to */
    tabStop?: boolean
  }>(),
  {
    fullName: undefined,
    width: undefined,
    startsGroup: false,
    notes: undefined,
    tabStop: false,
  },
)

const emit = defineEmits<{ focus: [] }>()

const hasFullName = computed(
  () => props.fullName !== undefined && props.fullName !== props.title,
)
// A long name takes two lines and can be cut off: it is in the tooltip
const lineLength = computed(() => getColumnNameLength(props.title))
</script>

<style scoped>
.table-column-header {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 0;
}

.table-column-header__note {
  display: flex;
  align-self: stretch;
  justify-content: flex-end;
  gap: 0.3em;
  min-width: 0;
  color: var(--ui-muted);
  font-size: 0.72rem;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  white-space: nowrap;
}

/*
  Takes the room that is left, and no room of its own from the column. A word
  that does not fit goes to a second line that is not shown, so it is there
  as a whole or not at all.
*/
.table-column-header__note-word {
  display: flex;
  flex: 1 1 0;
  flex-wrap: wrap;
  align-content: flex-start;
  justify-content: flex-end;
  width: 0;
  min-width: 0;
  height: 1lh;
  overflow: hidden;
}

.table-column-header__note-word::before {
  width: 0;
  height: 1lh;
  content: '';
}

.table-column-header__note-text {
  flex: none;
}

/* As wide as the values of the cells, which have their own font */
.table-column-sizer {
  display: block;
  flex: none;
  height: 0;
  font-size: var(--ui-font-size);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
</style>
