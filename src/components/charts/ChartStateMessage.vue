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
import { onMounted, ref, useTemplateRef, watch } from 'vue'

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
    /** Changes when the available width does */
    fitKey?: string
  }>(),
  {
    type: 'info',
    detail: undefined,
    actionLabel: undefined,
    loading: false,
    fittedLabel: undefined,
    fitKey: undefined,
  },
)

const emit = defineEmits<{ action: [] }>()

const row = useTemplateRef<HTMLElement>('row')
const label = useTemplateRef<HTMLElement>('label')
const extra = useTemplateRef<HTMLElement>('extra')
const compact = ref(false)

function getWidth(element: Element) {
  return element.getBoundingClientRect().width
}

/** The width of the button with its text, also while that is hidden */
function getFullWidth(button: HTMLElement) {
  const text = button.querySelector<HTMLElement>('[data-fitted]')
  if (!compact.value || !text) return getWidth(button)
  const gap = Number.parseFloat(getComputedStyle(button).columnGap) || 0
  // scrollWidth is rounded, so take the most it can stand for
  return getWidth(button) + text.scrollWidth + 0.5 + gap
}

// Whether the full button would be on the row of the text, computed so the
// button stays as it is while measuring
function fit() {
  const button = extra.value?.querySelector('button')
  if (props.fittedLabel === undefined || !button) {
    compact.value = false
    return
  }
  const element = row.value!
  const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0
  const [icon, ...others] = [...element.children].filter(
    (child) => child !== label.value && child !== extra.value,
  )
  label.value!.style.whiteSpace = 'nowrap'
  const text = getWidth(label.value!)
  label.value!.style.whiteSpace = ''
  const available = getWidth(element)
  const iconWidth = getWidth(icon) + gap
  // Text that does not fit next to the icon gets a row of its own
  const lead = iconWidth + text <= available ? iconWidth : 0
  const needed = [...others.map(getWidth), getFullWidth(button)].reduce(
    (sum, width) => sum + gap + width,
    lead + text,
  )
  compact.value = needed > available
}

onMounted(fit)
watch(
  () => [
    props.fittedLabel,
    props.fitKey,
    props.text,
    props.actionLabel,
    props.loading,
  ],
  fit,
  { flush: 'post' },
)
</script>
