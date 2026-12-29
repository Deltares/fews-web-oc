<template>
  <UiToggleGroup
    v-model="selected"
    :aria-label="t('logDisplay.levelFilter')"
    class="log-level-filter"
    size="sm"
    multiple
  >
    <!-- In pairs, so a narrow panel gets two lines of two -->
    <span v-for="(pair, index) in pairs" :key="index" class="log-level-pair">
      <UiToggle
        v-for="item in pair"
        :key="item.value"
        :value="item.value"
        class="log-level tw:text-sm"
      >
        <UiIcon
          :name="item.icon"
          size="sm"
          class="log-level__icon"
          :style="{ '--log-level-color': `var(--ui-${item.color})` }"
        />
        {{ item.title }}
      </UiToggle>
    </span>
  </UiToggleGroup>
</template>

<script setup lang="ts">
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { levelToIcon, levelToColor, levelToTitle, logLevels } from '@/lib/log'

const selected = defineModel<string[]>({ required: true })
const { t } = useI18n()

const pairs = computed(() => {
  const items = logLevels.map((level) => ({
    value: level,
    icon: levelToIcon(level),
    title: levelToTitle(level, t),
    color: levelToColor(level),
  }))
  return [items.slice(0, 2), items.slice(2)]
})
</script>

<style scoped>
/*
 * The text has the normal text colour. A selected level has a border and a
 * tint, another one has neither, so no colour is needed to tell them apart.
 */
.log-level-filter {
  --ui-toggle-text: var(--ui-on-surface);
  --ui-toggle-pressed-text: var(--ui-on-surface);
  --ui-toggle-pressed-bg: color-mix(
    in srgb,
    var(--ui-contrast) 8%,
    transparent
  );
  --ui-toggle-pressed-border: var(--ui-muted);

  display: flex;
  flex-wrap: wrap;
  /* On a touch screen the 44px targets of two lines must not overlap */
  gap: max(4px, var(--ui-target-size) - var(--ui-control-height-sm)) 4px;
}

.log-level-pair {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: inherit;
}

/* Separate buttons, not the joined ones of a toggle group */
.log-level-pair > .log-level {
  flex: 1 1 auto;
  margin: 0;
  padding-inline: 6px;
  border-radius: var(--ui-radius-control);
}

.log-level:not([data-pressed]) {
  border-color: transparent;
}

/* Mixed with the text colour: plain warning is below 3:1 on a light surface */
.log-level__icon {
  color: color-mix(in srgb, var(--log-level-color) 60%, var(--ui-contrast));
}

/*
 * Forced colours draw every border and drop the tint, so a selected level gets
 * the system colours of a selection.
 */
@media (forced-colors: active) {
  .log-level[data-pressed] {
    forced-color-adjust: none;
    border-color: Highlight;
    outline-color: CanvasText;
    background: Highlight;
    color: HighlightText;
  }

  .log-level[data-pressed] .log-level__icon {
    color: inherit;
  }
}
</style>
