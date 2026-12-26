<template>
  <UiPopover
    v-model:open="open"
    :presentation="presentation"
    :title="presentation === 'sheet' ? label : undefined"
    :label="label"
    side="bottom"
    align="start"
    :initial-focus="initialFocus"
  >
    <template #activator="{ props: activatorProps }">
      <slot name="activator" :props="activatorProps" :open="open" />
    </template>
    <template #default="{ close }">
      <div
        class="map-control-panel tw:-m-2 tw:flex tw:flex-col"
        :style="presentation === 'sheet' ? undefined : { width: cssWidth }"
      >
        <slot :close="close" :isSheet="presentation === 'sheet'" />
      </div>
    </template>
  </UiPopover>
</template>

<script setup lang="ts">
/**
 * The panel of a custom map control: a popover below its activator on a
 * desktop, and a bottom sheet on small screens and touch screens, where a
 * popover would cover the other controls (#2430).
 */
import { computed } from 'vue'
import { UiPopover } from '@/components/ui/popover'
import { useBreakpoints, useInputModality } from '@/services/useBreakpoints'
import { cssLength } from '@/components/ui/layout/length'

interface Props {
  /** The accessible name, and the title of the sheet */
  label: string
  /** Width of the popover: px, or a CSS length */
  width?: number | string
  /** What gets the focus when it opens, instead of its first control */
  initialFocus?: () => HTMLElement | null
}

const props = withDefaults(defineProps<Props>(), {
  width: 280,
  initialFocus: undefined,
})

const open = defineModel<boolean>('open', { default: false })

const { mobile } = useBreakpoints()
const { coarsePointer } = useInputModality()

const presentation = computed(() =>
  mobile.value || coarsePointer.value ? 'sheet' : 'popover',
)

const cssWidth = computed(() => cssLength(props.width))
</script>
