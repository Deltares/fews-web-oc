<template>
  <ul
    v-if="store.rows.length > 0"
    ref="list"
    :aria-label="t('whatIfRuns.label')"
    class="tw:m-0 tw:list-none tw:border-0 tw:border-b tw:border-solid tw:border-border tw:px-4 tw:py-1"
  >
    <WhatIfRunRow
      v-for="run in store.rows"
      :key="run.taskId"
      :run
      @remove="remove(run)"
    />
  </ul>
</template>

<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useWhatIfRunsStore, type WhatIfRun } from '@/stores/whatIfRuns'
import WhatIfRunRow from './WhatIfRunRow.vue'

const emit = defineEmits<{
  /** The last row was removed, with the focus in it */
  emptied: []
}>()

const { t } = useI18n()
const store = useWhatIfRunsStore()
const list = useTemplateRef('list')

async function remove(run: WhatIfRun) {
  const index = store.rows.indexOf(run)
  store.remove(run.taskId)
  await nextTick()
  if (store.rows.length === 0) {
    emit('emptied')
    return
  }
  // The focus goes to the button that took the place of this one
  const buttons =
    list.value?.querySelectorAll<HTMLElement>('[data-remove]') ?? []
  buttons[Math.min(index, buttons.length - 1)]?.focus()
}
</script>
