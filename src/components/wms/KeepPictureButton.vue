<template>
  <UiButton
    size="md"
    :prepend-icon="isShort ? undefined : 'mdi-compare'"
    :variant="inSheet ? 'outlined' : 'text'"
    :aria-label="isShort ? t('keptPicture.keep') : undefined"
    :aria-description="hint"
    :title="hint"
    :disabled="!!reason"
    focusable-when-disabled
    class="tw:normal-case"
    data-testid="keep-picture"
    @click="emit('keep')"
  >
    <UiIcon v-if="isShort" name="mdi-compare" />
    <template v-else>{{ t('keptPicture.keep') }}</template>
  </UiButton>
</template>

<script setup lang="ts">
/** Keeps the picture on the map, to compare the map with it */
import { useElementSize } from '@vueuse/core'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useMap } from '@/services/useMap'

/** Below this width of the map the other controls need the room */
const MIN_WIDTH_WITH_TEXT = 1100

const props = defineProps<{
  /** Why there is nothing to keep now */
  reason?: string
  inSheet?: boolean
}>()
const emit = defineEmits<{ keep: [] }>()

const { t } = useI18n()
const { map } = useMap()
const { width } = useElementSize(() => map?.getContainer())
const isShort = computed(
  () => !props.inSheet && width.value < MIN_WIDTH_WITH_TEXT,
)
const hint = computed(() => props.reason ?? t('keptPicture.keepHint'))
</script>
