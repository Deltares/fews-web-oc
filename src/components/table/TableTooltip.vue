<template>
  <div v-show="props.value" class="table-tooltip__value">
    <UiIcon name="mdi-numeric" size="1.5em" />
    {{ props.value }} {{ props.unit }}
  </div>
  <div v-show="props.flag">
    <UiIcon
      name="mdi-flag-variant"
      size="1.5em"
      :style="{ color: props.flagColor }"
    />
    {{ props.flagName }}
  </div>
  <div v-show="props.flagSource">
    <UiIcon name="mdi-access-point" size="1.5em" />
    {{ props.flagSource }}
  </div>
  <div v-show="props.comment">
    <UiIcon name="mdi-comment" size="1.5em" /> {{ props.comment }}
  </div>
  <div v-show="props.user">
    <UiIcon name="mdi-account" size="1.5em" /> {{ props.user }}
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
interface Props {
  /** The value as it was received, without the zeros the column adds */
  value?: string
  unit?: string
  flag?: string
  flagName?: string
  flagSource?: string
  flagColor?: string
  user?: string
  comment?: string
}

const props = withDefaults(defineProps<Props>(), {
  value: '',
  unit: '',
  flag: '',
  flagName: '',
  flagSource: '',
  user: '',
  comment: '',
})
</script>

<style scoped>
.table-tooltip__value {
  font-variant-numeric: tabular-nums;
}
</style>
