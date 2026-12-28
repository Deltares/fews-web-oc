<template>
  <section class="point-readout" :aria-label="t('pointValue.title')">
    <p class="point-readout__main" data-testid="point-value">
      <template v-if="text.value">
        <span class="point-readout__number">{{ text.value.number }}</span>
        {{ ' ' }}
        <span v-if="text.value.unit" class="point-readout__part">{{
          text.value.unit
        }}</span>
        <template v-if="text.value.direction">
          {{ ' · ' }}
          <span class="point-readout__part">{{ text.value.direction }}</span>
        </template>
      </template>
      <template v-else>{{ text.main }}</template>
    </p>
    <UiIconButton
      icon="mdi-close"
      size="sm"
      :label="t('pointValue.close')"
      @click="emit('close')"
    />
    <!-- Always a line, so that the legend does not jump at each step -->
    <p class="point-readout__details">
      <template v-if="text.details.length === 0">&nbsp;</template>
      <template v-for="(detail, index) in text.details" :key="index">
        <template v-if="index > 0">{{ ' · ' }}</template>
        <span class="point-readout__part">{{ detail }}</span>
      </template>
    </p>
    <div class="point-readout__foot">
      <p class="point-readout__place">{{ text.place }}</p>
      <UiButton
        v-if="hasFailed"
        size="sm"
        variant="outlined"
        @click="emit('retry')"
        >{{ t('mapStatus.retry') }}</UiButton
      >
      <UiButton
        v-else-if="canOpenChart"
        size="sm"
        variant="outlined"
        @click="emit('openChart')"
        >{{ t('pointValue.openChart') }}</UiButton
      >
    </div>
  </section>
</template>

<script setup lang="ts">
/** The value of the map picture at the point that the user picked */
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { PointText } from '@/lib/map/pointText'

defineProps<{
  text: PointText
  hasFailed: boolean
  /** Not when the chart of this point is open */
  canOpenChart: boolean
}>()
const emit = defineEmits<{ close: []; retry: []; openChart: [] }>()

const { t } = useI18n()
</script>

<style scoped>
.point-readout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0 8px;
  align-items: center;
  padding-bottom: 2px;
  /* Between words, and within one only when it is wider than the legend */
  overflow-wrap: break-word;
}

.point-readout p {
  margin: 0;
}

/* The button goes below the place when there is no room next to it */
.point-readout__foot {
  display: flex;
  grid-column: 1 / -1;
  flex-wrap: wrap;
  gap: 0 8px;
  align-items: center;
  justify-content: space-between;
}

.point-readout__main {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.point-readout__number {
  white-space: nowrap;
}

.point-readout__details,
.point-readout__place {
  font-size: 0.85em;
}

.point-readout__details {
  grid-column: 1 / -1;
}

/* A part goes to the next line as a whole, when it fits there */
.point-readout__part {
  display: inline-block;
  max-width: 100%;
}

.point-readout__place {
  color: var(--ui-muted);
  font-variant-numeric: tabular-nums;
}
</style>
