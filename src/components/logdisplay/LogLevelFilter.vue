<template>
  <UiToggleGroup v-model="selected" aria-label="Log levels" multiple>
    <UiToggle
      v-for="item in logLevelsItems"
      :key="item.id"
      :value="item.value"
      :style="{ color: `var(--ui-${item.color})` }"
      :icon="item.icon"
      class="tw:text-sm"
      size="sm"
    >
      {{ item.title }}
    </UiToggle>
  </UiToggleGroup>
</template>

<script setup lang="ts">
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import { computed } from 'vue'
import { levelToIcon, levelToColor, levelToTitle, logLevels } from '@/lib/log'

const selected = defineModel<string[]>({ required: true })

const logLevelsItems = computed(() =>
  logLevels.map((logLevel) => {
    return {
      id: logLevel,
      icon: levelToIcon(logLevel),
      title: levelToTitle(logLevel),
      color: levelToColor(logLevel),
      value: logLevel,
    }
  }),
)
</script>
