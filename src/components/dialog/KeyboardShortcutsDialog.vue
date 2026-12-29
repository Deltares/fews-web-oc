<template>
  <UiDialog
    v-model:open="open"
    :title="t('shortcuts.title')"
    :max-width="560"
    data-test-id="keyboard-shortcuts-dialog"
  >
    <section
      v-for="section in sections"
      :key="section.title"
      class="tw:not-first:mt-4"
    >
      <h3 class="tw:m-0 tw:mb-1 tw:text-sm tw:font-medium">
        {{ section.title }}
      </h3>
      <dl class="tw:m-0">
        <div
          v-for="item in section.items"
          :key="item.description"
          class="tw:flex tw:items-baseline tw:justify-between tw:gap-4 tw:py-1 tw:border-b tw:border-(--ui-border) tw:last:border-b-0"
        >
          <dt class="tw:text-(--ui-muted)">
            {{ item.description }}
            <span v-if="item.off" class="tw:text-xs">
              ({{ t('shortcuts.offInSettings') }})
            </span>
          </dt>
          <dd class="tw:m-0 tw:shrink-0 tw:whitespace-nowrap">
            <template v-for="(hint, index) in item.hints" :key="hint">
              <span v-if="index > 0" class="tw:mx-1 tw:text-(--ui-muted)"
                >/</span
              >
              <kbd>{{ hint }}</kbd>
            </template>
            <span v-if="item.with" class="tw:ms-1">+ {{ item.with }}</span>
          </dd>
        </div>
      </dl>
    </section>
    <template #actions>
      <UiButton
        variant="tonal"
        prepend-icon="mdi-keyboard-outline"
        data-test-id="show-shortcuts-on-page"
        @click="showOnPage"
        >{{ t('shortcuts.showOnPage') }}</UiButton
      >
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
/**
 * Lists every keyboard shortcut of the app, from the definitions, by group.
 * Those of the time slider only when one is to be seen as the list opens.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatShortcut } from '@ui-sdk/vue/shortcuts'
import { UiDialog } from '@/components/ui/dialog'
import UiButton from '@/components/ui/button/UiButton.vue'
import { showShortcutHints } from '@/services/useShortcut/hints'
import {
  getShortcutDefinition,
  isSingleKeyShortcut,
  shortcutAlternatives,
  shortcutDescriptionKey,
  shortcutGroupKey,
  shortcutGroups,
} from '@/lib/shortcuts/definitions'
import { useSingleKeyShortcutsEnabled } from '@/services/useShortcut'
import { hasShownTimeSlider } from '@/services/useShortcut/timeSlider'

const open = defineModel<boolean>({ default: false })

const { t } = useI18n()
const singleKeyEnabled = useSingleKeyShortcutsEnabled()

/** Closes the dialog and shows the shortcuts on the page */
function showOnPage() {
  open.value = false
  showShortcutHints()
}

// Kept while the dialog closes, so that the list does not shrink as it goes
const hasTimeKeys = computed<boolean>((previous) =>
  open.value ? hasShownTimeSlider() : !!previous,
)
const groups = computed(() =>
  shortcutGroups().filter(({ group }) => group !== 'time' || hasTimeKeys.value),
)

const sections = computed(() =>
  groups.value.map(({ group, ids }) => ({
    title: t(shortcutGroupKey(group)),
    items: ids.map((id) => {
      const definition = getShortcutDefinition(id)
      return {
        description: t(shortcutDescriptionKey(id)),
        hints: shortcutAlternatives(definition.keys).map((keys) =>
          formatShortcut(keys),
        ),
        with: definition.with && t(definition.with),
        // Keys a component handles while it has focus are not affected
        off:
          !singleKeyEnabled.value &&
          definition.handledBy === 'registry' &&
          isSingleKeyShortcut(definition.keys),
      }
    }),
  })),
)
</script>
