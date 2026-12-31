<template>
  <UiNavigationDrawer
    v-model:open="drawer"
    tag="nav"
    :label="t('layout.mainNavigation')"
    :temporary="mode === 'hidden'"
    :width="320"
    rail-width="var(--ui-rail-width)"
    expand-on-hover
    :rail="mode === 'rail'"
  >
    <template #prepend="state"><slot name="prepend" v-bind="state" /></template>
    <div ref="sidebarHost" class="tw:h-full" />
    <template #append="state"><slot name="append" v-bind="state" /></template>
  </UiNavigationDrawer>
  <!-- Keep the target alive when the drawer switches between modal and inline. -->
  <div hidden>
    <Teleport :to="sidebarHost" :disabled="!sidebarHost">
      <div id="web-oc-sidebar-target" class="tw:flex tw:flex-col tw:h-full" />
    </Teleport>
  </div>
</template>
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { UiNavigationDrawer } from '@/components/ui/drawer'
import type { NavigationMode } from './navigationMode'

const { t } = useI18n()

defineProps<{ mode: NavigationMode }>()
const drawer = defineModel<boolean>({ required: true })
const sidebarHost = useTemplateRef('sidebarHost')
</script>
