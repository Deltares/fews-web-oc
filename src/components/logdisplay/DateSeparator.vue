<template>
  <div class="date-separator__container">
    <div class="date-separator__line"></div>
    <div class="date-separator__text">{{ formattedDate }}</div>
    <div class="date-separator__line"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDayLabel } from './useDayLabel'

interface Props {
  /** A day in the display time zone, as yyyy-MM-dd. */
  date: string
}

const { dayLabel } = useDayLabel()
const props = defineProps<Props>()

const formattedDate = computed(() => dayLabel(props.date))
</script>

<style scoped>
.date-separator__container {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 16px 0;
  gap: 12px;
  width: 100%;
}

.date-separator__text {
  font-size: 0.85rem;
  color: var(--ui-muted);
  padding: 0 8px;
  white-space: nowrap;
}

.date-separator__line {
  flex: 1;
  height: 1px;
  background-color: var(--ui-border);
}
</style>
