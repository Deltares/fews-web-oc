<template>
  <UiIcon :name="icon" size="1.5em" />
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toCharacterIcon } from '@/lib/icons'
import type { ColumnItem } from '@/components/general/ColumnItem'
import { computed } from 'vue'

interface Props {
  item: ColumnItem
  leaf?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  leaf: false,
})

const icon = computed(
  () =>
    props.item.icon ??
    toCharacterIcon(
      props.item.name,
      props.leaf ? undefined : '-circle-outline',
    ),
)
</script>
