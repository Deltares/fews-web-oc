<template>
  <LocationGeometryIcon
    v-if="kind.geometry !== 'points' || !kind.iconName"
    :hasPointFeatures="kind.geometry === 'points'"
    :hasLineFeatures="kind.geometry === 'lines'"
    :hasNonPointFeatures="kind.geometry === 'areas'"
    :isDark="isDark"
  />
  <UiIcon v-else :name="toResourceIcon(kind.iconName)" :size="16" />
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import LocationGeometryIcon from '@/components/wms/locations/LocationGeometryIcon.vue'
import { toResourceIcon } from '@/lib/icons'
import type { LocationKind } from '@/lib/map'

defineProps<{ kind: LocationKind; isDark: boolean }>()
</script>
