<template>
  <!-- Not followed: the router does not see a change of the address -->
  <a :href="`#${target}`" class="skip-link" @click.prevent="skip">{{
    t('layout.skipToContent')
  }}</a>
</template>

<script setup lang="ts">
/**
 * The first tab stop of the page, only visible with the focus: it moves the
 * focus over the bars and the navigation to the content.
 */
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  /** The id of the content */
  target: string
}>()

const { t } = useI18n()

function skip() {
  const content = document.getElementById(props.target)
  if (!content) return
  // Only for now: else each click in the content would move the focus to it
  content.tabIndex = -1
  content.addEventListener('blur', () => content.removeAttribute('tabindex'), {
    once: true,
  })
  content.focus({ preventScroll: true })
}
</script>

<style scoped>
.skip-link {
  position: fixed;
  inset-block-start: 8px;
  inset-inline-start: 8px;
  z-index: 10000;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  min-height: var(--ui-control-height);
  padding-inline: 1rem;
  border-radius: var(--ui-radius-control);
  background: var(--ui-surface);
  color: var(--ui-on-surface);
  font-size: var(--ui-font-size);
  font-weight: 500;
  text-decoration: underline;
  outline: 2px solid var(--ui-brand);
  box-shadow: var(--ui-shadow-dialog);
}

.skip-link:not(:focus) {
  clip-path: inset(50%);
}
</style>
