<template>
  <output
    ref="row"
    class="chart-state-message tw:flex tw:w-full tw:flex-wrap tw:items-center tw:justify-center tw:gap-2 tw:text-center"
    :title="detail"
  >
    <UiIcon
      :name="
        type === 'error'
          ? 'mdi-alert-circle-outline'
          : 'mdi-information-outline'
      "
    />
    <span ref="label">{{ text }}</span>
    <UiButton
      v-if="actionLabel"
      variant="outlined"
      size="sm"
      :loading="loading"
      @click="emit('action')"
      >{{ actionLabel }}</UiButton
    >
    <!-- More buttons, which are part of the same row -->
    <div v-if="$slots.default" ref="extra" class="tw:flex">
      <slot :compact="compact" />
    </div>
  </output>
</template>

<script setup lang="ts">
/** Why a chart has no lines, in place of or over its plot */
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useResizeObserver } from '@vueuse/core'
import { nextTick, ref, useTemplateRef, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    text: string
    type?: 'info' | 'error'
    detail?: string
    actionLabel?: string
    loading?: boolean
    /**
     * The full label of the button in the slot. When that does not fit on the
     * row of the text, the slot gets `compact`.
     */
    fittedLabel?: string
  }>(),
  {
    type: 'info',
    detail: undefined,
    actionLabel: undefined,
    loading: false,
    fittedLabel: undefined,
  },
)

const emit = defineEmits<{ action: [] }>()

const row = useTemplateRef<HTMLElement>('row')
const label = useTemplateRef<HTMLElement>('label')
const extra = useTemplateRef<HTMLElement>('extra')
const compact = ref(false)

// Tries the full button first, and measures whether it wrapped
async function fit() {
  compact.value = false
  if (props.fittedLabel === undefined) return
  await nextTick()
  if (!label.value || !extra.value) return
  compact.value =
    extra.value.offsetTop >= label.value.offsetTop + label.value.offsetHeight
}

// Only the width, as the button itself can change the height
let width = 0
useResizeObserver(row, ([entry]) => {
  if (entry.contentRect.width === width) return
  width = entry.contentRect.width
  void fit()
})
watch(() => [props.fittedLabel, props.text, props.actionLabel], fit, {
  flush: 'post',
})
</script>
