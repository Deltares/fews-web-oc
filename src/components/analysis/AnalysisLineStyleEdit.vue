<template>
  <UiSelect
    v-model="lineStyle"
    :items="items"
    class="tw:w-36"
    :label="t('analysis.lineStyle')"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import { lineStyles } from '@/lib/charts/styles'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { computed } from 'vue'

interface Props {
  item: TimeSeriesDisplaySubplotItem
}

const props = defineProps<Props>()
const { t } = useI18n()

const items = computed(() =>
  lineStyles.map(({ value }) => ({
    value,
    label: t(`analysis.lineStyles.${value}`),
  })),
)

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
