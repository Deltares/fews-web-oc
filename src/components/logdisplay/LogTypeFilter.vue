<template>
  <UiFilterSelect
    v-model="modelValue"
    :items="items"
    :label="t('logDisplay.logTypes')"
  />
</template>

<script setup lang="ts">
import { logTypes, type LogType } from '@/lib/log'
import UiFilterSelect from '@/components/ui/select/UiFilterSelect.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const modelValue = defineModel<LogType[]>({ required: true })

const items = computed(() =>
  logTypes.map((logType) => {
    return {
      id: logType,
      title: t(`logDisplay.type.${logType}`),
      value: logType,
    }
  }),
)
</script>
