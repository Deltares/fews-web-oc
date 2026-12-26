<template>
  <!-- Takes only the room that is left: the text shortens and then goes,
       before the date or the buttons lose any -->
  <span ref="room" class="slider-data-info">
    <span v-if="shown" class="slider-data-info__text" data-testid="data-info">{{
      shown
    }}</span>
    <span ref="measures" class="slider-data-info__measures" aria-hidden="true">
      <span v-for="text in texts" :key="text" :data-text="text" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useElementSize } from '@vueuse/core'

interface Props {
  /** From long to short */
  texts: string[]
}
const props = defineProps<Props>()

const { width } = useElementSize(useTemplateRef('room'))
const measures = useTemplateRef('measures')
const widths = ref<number[]>([])

watch(
  [() => props.texts, width],
  () => {
    widths.value = [...(measures.value?.children ?? [])].map(
      (element) => element.getBoundingClientRect().width,
    )
  },
  { flush: 'post' },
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
  font-size: calc(var(--ui-font-size) * 0.9);
  font-variant-numeric: tabular-nums;
  color: var(--ui-muted);
}

.slider-data-info__text {
  padding-inline: 8px;
  white-space: nowrap;
}

.slider-data-info__measures {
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

.slider-data-info__measures > *::before {
  content: attr(data-text);
}
</style>
