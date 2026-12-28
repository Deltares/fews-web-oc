<template>
  <!-- Takes only the room that is left: the difference with now gives way
       first, then the text shortens and goes, before the date or the buttons
       lose any -->
  <span ref="room" class="slider-data-info">
    <!-- Keeps its room also while there is no difference to tell, so that
         nothing moves when it comes and goes -->
    <span v-if="isOffsetShown" class="slider-data-info__offset">
      <span class="slider-data-info__offset-room" aria-hidden="true">
        <span v-for="text in offsetWidths" :key="text" :data-text="text" />
      </span>
      <UiTooltip
        v-if="offset?.text"
        :text="offset.hint"
        side="top"
        type="description"
        toggleable
      >
        <template #activator="{ props: tooltipProps }">
          <button
            v-bind="tooltipProps"
            type="button"
            class="slider-data-info__offset-button"
            data-testid="slider-now-offset"
          >
            {{ offset.text }}
          </button>
        </template>
      </UiTooltip>
    </span>
    <!-- Without room it is still there for a screen reader -->
    <span v-else-if="offset?.text" class="tw:sr-only"
      >{{ offset.text }} {{ offset.hint }}</span
    >
    <span v-if="shown" class="slider-data-info__text" data-testid="data-info">{{
      shown
    }}</span>
    <span ref="measures" class="slider-data-info__measures" aria-hidden="true">
      <span v-for="text in texts" :key="text" :data-text="text" />
    </span>
    <span
      ref="offsetMeasure"
      class="slider-data-info__offset-measure"
      aria-hidden="true"
    >
      <span v-for="text in offsetWidths" :key="text" :data-text="text" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import type { StepOffset } from '@/lib/time/stepOffset'

interface Props {
  /** From long to short */
  texts: string[]
  /** The difference of the shown step with now */
  offset?: StepOffset
}
const props = defineProps<Props>()

const { width } = useElementSize(useTemplateRef('room'))
const measures = useTemplateRef('measures')
const widths = ref<number[]>([])
const offsetMeasure = useTemplateRef('offsetMeasure')
const offsetWidth = ref(0)

const offsetWidths = computed(() => [...new Set(props.offset?.widths)])

watch(
  [() => props.texts, offsetWidths, width],
  () => {
    widths.value = [...(measures.value?.children ?? [])].map(
      (element) => element.getBoundingClientRect().width,
    )
    offsetWidth.value = offsetMeasure.value?.getBoundingClientRect().width ?? 0
  },
  { flush: 'post' },
)

// Only beside the whole of what the data is
const isOffsetShown = computed(
  () =>
    offsetWidths.value.length > 0 &&
    offsetWidth.value > 0 &&
    offsetWidth.value + (widths.value[0] ?? 0) <= width.value,
)
const shown = computed(() =>
  props.texts.find((_, index) => widths.value[index] <= width.value),
)

/** There is something to say, and no room for any of it */
const emit = defineEmits<{ omitted: [isOmitted: boolean] }>()
watch(
  () =>
    props.texts.length > 0 &&
    widths.value.length === props.texts.length &&
    shown.value === undefined,
  (isOmitted) => emit('omitted', isOmitted),
  { immediate: true },
)
</script>

<style scoped>
.slider-data-info {
  position: relative;
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  align-self: stretch;
  align-items: center;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  color: var(--ui-muted);
}

.slider-data-info__text,
.slider-data-info__measures {
  font-size: calc(var(--ui-font-size) * 0.9);
}

.slider-data-info__text {
  padding-inline: 8px;
  white-space: nowrap;
}

.slider-data-info__measures,
.slider-data-info__offset-measure {
  position: absolute;
  top: 0;
  left: 0;
  visibility: hidden;
}

/* Measured as the text is shown, without being part of the content */
.slider-data-info__measures > * {
  position: absolute;
  padding-inline: 8px;
  white-space: nowrap;
}

/* As wide as the widest of its texts, with the space after the date */
.slider-data-info__offset,
.slider-data-info__offset-measure {
  display: grid;
  width: max-content;
  padding-inline-start: 0.35em;
  white-space: nowrap;
}

.slider-data-info__offset {
  flex: none;
}

.slider-data-info__offset > *,
.slider-data-info__offset-measure > * {
  grid-area: 1 / 1;
}

.slider-data-info__offset-room {
  display: grid;
  visibility: hidden;
}

.slider-data-info__offset-room > * {
  grid-area: 1 / 1;
}

.slider-data-info__offset-room > *::before,
.slider-data-info__measures > *::before,
.slider-data-info__offset-measure > *::before {
  content: attr(data-text);
}

.slider-data-info__offset-button {
  justify-self: start;
  padding: 0;
  font: inherit;
  color: inherit;
  cursor: default;
  background: none;
  border: 0;
  border-radius: var(--ui-radius-control);
}

.slider-data-info__offset-button:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: -2px;
}
</style>
