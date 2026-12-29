<template>
  <UiButton
    variant="outlined"
    size="sm"
    :prepend-icon="busy ? undefined : icon"
    class="tw:shrink-0"
    :class="{ 'tw:px-1!': !showText }"
    :active="isOn"
    :aria-pressed="isOn"
    :aria-label="showText ? undefined : label"
    :title="showText ? undefined : label"
    :aria-busy="busy || undefined"
  >
    <!-- In the place of the icon. Not `loading` of the button, as a second
         press stops the search -->
    <UiProgressCircular v-if="busy" size="sm" />
    <!-- On is a check mark, not only a colour. It takes no room of its own
         beside the icon, and the copy for measuring always has it. -->
    <span v-if="showText">{{ label }}</span>
    <UiIcon v-if="showText && (isOn || probe)" name="mdi-check" size="sm" />
    <span
      v-else-if="isOn"
      class="tw:absolute tw:right-0 tw:bottom-0 tw:inline-flex"
    >
      <UiIcon name="mdi-check" size="sm" />
    </span>
  </UiButton>
</template>

<script setup lang="ts">
/** A switch of the run line for what the chart shows, e.g. the previous run */
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'

defineProps<{
  icon: string
  label: string
  isOn: boolean
  busy?: boolean
  /** Without it the label is that of an icon */
  showText: boolean
  /** The copy for measuring */
  probe?: boolean
}>()
</script>
