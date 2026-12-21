<template>
  <UiSelect
    v-model="lineStyle"
    :items="lineStyles"
    class="tw:w-36"
    label="Line Style"
  />
</template>

<script setup lang="ts">
import UiSelect from '@/components/ui/select/UiSelect.vue'
import { lineStyles } from '@/lib/charts/styles'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { computed } from 'vue'

interface Props {
  item: TimeSeriesDisplaySubplotItem
}

const props = defineProps<Props>()

const lineStyle = computed({
  get: () => props.item.lineStyle?.split(';')[0],
  set: (value) => {
    const currentStyle = props.item.lineStyle ?? ''
    const currentEnding = currentStyle.split(';')[1]
    const newStyle = value + (currentEnding ? `;${currentEnding}` : '')
    emit('update:item', { ...props.item, lineStyle: newStyle })
  },
})

const emit = defineEmits<{
  'update:item': [item: TimeSeriesDisplaySubplotItem]
}>()
</script>
