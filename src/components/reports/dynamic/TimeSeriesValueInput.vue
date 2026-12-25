<template>
  <!-- Use a text input because Edge ignores the English locale and may use a comma as the decimal separator. -->
  <input
    :aria-label="t('dynamicReport.valueInputLabel', { time: node.time })"
    v-model="value"
    class="time-series-value-input"
    type="text"
    :inputmode="node.inputType === 'number' ? 'decimal' : 'text'"
    :placeholder="t('dynamicReport.valueInputPlaceholder')"
    @input="onInput"
    @blur="emit('leave')"
  />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  DynamicReportEdit,
  DynamicReportNode,
} from '@/lib/dynamic-report/nodes'

interface Props {
  node: Pick<
    DynamicReportNode,
    'inputType' | 'timeSeriesIndex' | 'time' | 'value'
  >
}

const props = defineProps<Props>()

const { t } = useI18n()

const emit = defineEmits<{
  change: [edit: DynamicReportEdit]
  /** The user is done typing */
  leave: []
}>()

const value = ref(props.node.value)
watch(
  () => props.node.value,
  (newValue) => {
    value.value = newValue
  },
)

function onInput() {
  emit('change', {
    timeSeriesIndex: props.node.timeSeriesIndex,
    time: props.node.time,
    value: value.value,
  })
}
</script>
