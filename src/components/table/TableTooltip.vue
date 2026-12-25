<template>
  <div v-show="props.value" class="table-tooltip__value">
    <UiIcon name="mdi-numeric" size="1.5em" />
    {{ props.value }} {{ props.unit }}
  </div>
  <div v-show="props.noValue">
    <UiIcon name="mdi-border-none-variant" size="1.5em" />
    {{ props.noValue }}
  </div>
  <div v-show="props.gap" class="table-tooltip__detail">{{ props.gap }}</div>
  <div v-show="props.flag">
    <UiIcon
      name="mdi-flag-variant"
      size="1.5em"
      :style="{ color: props.flagColor }"
    />
    {{ props.flagName }}
  </div>
  <div v-show="props.run" class="table-tooltip__detail">{{ props.run }}</div>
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
  /** The name of a place without a value where one was expected */
  noValue?: string
  /** From when to when the value is missing, and at how many times */
  gap?: string
  flag?: string
  flagName?: string
  /** The place of the value among those with the same flag around it */
  run?: string
  flagSource?: string
  flagColor?: string
  user?: string
  comment?: string
}

const props = withDefaults(defineProps<Props>(), {
  value: '',
  unit: '',
  noValue: '',
  gap: '',
  flag: '',
  flagName: '',
  run: '',
  flagSource: '',
  user: '',
  comment: '',
})
</script>

<style scoped>
.table-tooltip__value,
.table-tooltip__detail {
  font-variant-numeric: tabular-nums;
}

/* Under the line it adds to, as far in as its text */
.table-tooltip__detail {
  padding-left: calc(1.5em + 0.25em);
}
</style>
