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
      v-if="fullName !== undefined && fullName !== title"
      :title="title"
      :full-name="fullName"
      :tab-stop="tabStop"
      @focus="emit('focus')"
    />
    <span v-else class="table-column-header__name">{{ title }}</span>
    <!-- Not shown: keeps the column as wide as its longest value -->
    <span class="table-column-sizer" aria-hidden="true" :style="{ width }" />
  </span>
</template>

<script setup lang="ts">
import TableHeaderName from './TableHeaderName.vue'

withDefaults(
  defineProps<{
    /** What the header shows: within a group what tells the series apart */
    title: string
    /** The name of the series with its unit; a tooltip when it is longer */
    fullName?: string
    /** The room for the longest value of the column, as a CSS width */
    width?: string
    /** The column is the first of a group, or the first after one */
    startsGroup?: boolean
    /** Whether its name is the one the Tab key goes to */
    tabStop?: boolean
  }>(),
  { fullName: undefined, width: undefined, startsGroup: false, tabStop: false },
)

const emit = defineEmits<{ focus: [] }>()
</script>

<style scoped>
.table-column-header {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 0;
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
