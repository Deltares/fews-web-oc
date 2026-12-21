<template>
  <span v-if="tableSeriesDatum" class="table-cell-with-flag">
    <div class="circle" :style="flagStyle"></div>
    <span class="value">
      {{ tableSeriesDatum.y }}
    </span>
    <UiIcon
      name="mdi-comment-outline"
      v-if="tableSeriesDatum.comment"
      class="comment-icon"
    />
  </span>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'
import { computed, inject } from 'vue'
import { resolveCSSVariable } from '@/lib/utils/resolveCSSVariable'
import { flagColorResolverKey } from './flagColorResolver'

interface Props {
  id: string
  item: TableData
}

const props = defineProps<Props>()
const resolveFlagColor = inject(flagColorResolverKey, resolveCSSVariable)

function isTableSeriesData(
  item: TableData[keyof TableData],
): item is Partial<TableSeriesData> {
  return (item as Partial<TableSeriesData>).y !== undefined
}

const tableSeriesDatum = computed(() => {
  if (
    props.item[props.id] !== undefined &&
    isTableSeriesData(props.item[props.id])
  ) {
    return props.item[props.id] as Partial<TableSeriesData>
  }
  return undefined
})

const flagStyle = computed(() => {
  const flagColor = tableSeriesDatum.value?.flagColor
  return {
    backgroundColor: flagColor,
    border:
      flagColor && resolveFlagColor(flagColor) === 'none' ? 'none' : undefined,
  }
})
</script>

<style scoped>
.circle {
  display: inline-block;
  width: 10px;
  height: 10px;
  border: 1px solid;
  border-radius: 50%;
  margin: auto 2px;
}

.table-cell-with-flag {
  z-index: -1;
  width: 100%;
  display: inline-block;
  min-width: 80px;
}

.comment-icon {
  margin: 2px;
  color: #9e9e9e;
}

.value {
  display: inline-block;
  line-height: 100%;
  min-width: 10px;
}
</style>
