<template>
  <!-- With its text in a line of 40rem, else the icon alone. That follows the
       width of the line and not what it says, so a press moves nothing -->
  <UiButton
    variant="outlined"
    size="sm"
    class="tw:shrink-0 tw:px-1! tw:@min-[40rem]:px-(--ui-control-px-sm)!"
    :active="isOn"
    :aria-pressed="isOn"
    :title="label"
    :aria-busy="busy || undefined"
  >
    <!-- In the place of the icon. Not `loading` of the button, as a second
         press stops the search -->
    <UiProgressCircular v-if="busy" size="sm" />
    <UiIcon
      v-else
      :name="icon"
      size="sm"
      :class="{ 'tw:@min-[40rem]:hidden!': isOn }"
    />
    <span class="tw:sr-only tw:@min-[40rem]:not-sr-only">{{ label }}</span>
    <!-- On is a check mark, not only a colour: in the place of the icon, or
         on it, so the button keeps its size -->
    <span
      v-if="isOn && !busy"
      class="tw:absolute tw:right-0 tw:bottom-0 tw:inline-flex tw:@min-[40rem]:static tw:@min-[40rem]:-order-1"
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
}>()
</script>
