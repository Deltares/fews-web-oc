<template>
  <UiFilterSelect v-model="modelValue" :items="items" label="Log Types" />
</template>

<script setup lang="ts">
import { logTypes, type LogType } from '@/lib/log'
import UiFilterSelect from '@/components/ui/select/UiFilterSelect.vue'
import { ref } from 'vue'

const modelValue = defineModel<LogType[]>({ required: true })

const items = ref(
  logTypes.map((logType) => {
    return {
      id: logType,
      title: logType,
      value: logType,
    }
  }),
)
</script>
