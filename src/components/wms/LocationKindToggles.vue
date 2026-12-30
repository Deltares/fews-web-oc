<template>
  <UiToggleGroup
    v-model="shownIds"
    multiple
    size="bar"
    :aria-label="t('mapFilters.kinds')"
    class="location-kind-toggles"
  >
    <UiTooltip
      v-for="{ kind, name } in kinds"
      :key="kind.id"
      :text="name"
      :delay="tooltipDelay"
    >
      <template #activator="{ props: tooltipProps }">
        <UiToggle
          v-bind="tooltipProps"
          :value="kind.id"
          :aria-label="name"
          class="location-kind"
        >
          <span class="location-kind__icon">
            <LocationKindIcon :kind="kind" :isDark="isDark" />
          </span>
          <span v-if="named && kind.label" class="location-kind__name">
            {{ name }}
          </span>
        </UiToggle>
      </template>
    </UiTooltip>
  </UiToggleGroup>
</template>

<script setup lang="ts">
/** A button per kind of location; one that is not pressed is off the map */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import { UiTooltip } from '@/components/ui/tooltip'
import LocationKindIcon from '@/components/wms/LocationKindIcon.vue'
import type { LocationKind } from '@/lib/map'

interface Props {
  kinds: { kind: LocationKind; name: string }[]
  /** Shows the names that FEWS has for the kinds next to the icons */
  named?: boolean
  isDark: boolean
  tooltipDelay?: number
}

const props = withDefaults(defineProps<Props>(), { tooltipDelay: 500 })
const hiddenKinds = defineModel<string[]>('hiddenKinds', { required: true })
const { t } = useI18n()

const shownIds = computed<string[]>({
  get: () =>
    props.kinds
      .map(({ kind }) => kind.id)
      .filter((id) => !hiddenKinds.value.includes(id)),
  set: (shown) => {
    // The kinds of other nodes stay as they are
    const own = props.kinds.map(({ kind }) => kind.id)
    hiddenKinds.value = [
      ...hiddenKinds.value.filter((id) => !own.includes(id)),
      ...own.filter((id) => !shown.includes(id)),
    ]
  },
})
</script>

<style scoped>
/* Pressed is how a kind normally is, so it is not filled like other toggles */
.location-kind-toggles {
  --ui-toggle-pressed-bg: transparent;
  --ui-toggle-pressed-text: var(--ui-on-surface);
  --ui-toggle-pressed-border: var(--ui-border);
  --ui-toggle-text: var(--ui-muted);
  margin-inline: 4px;
}

.location-kind {
  padding-inline: 4px;
}

.location-kind:not([data-pressed]) {
  border-style: dashed;
  border-color: var(--ui-muted);
}

.location-kind__icon {
  position: relative;
  display: inline-flex;
}

/* Struck through, also where the icon has a colour of its own */
.location-kind:not([data-pressed]) .location-kind__icon::after {
  content: '';
  position: absolute;
  inset: 50% -3px auto;
  height: 2px;
  background: var(--ui-on-surface);
  box-shadow: 0 0 0 1px var(--ui-surface);
  transform: rotate(-45deg);
}

.location-kind:not([data-pressed]) .location-kind__icon > * {
  opacity: 0.5;
}

.location-kind:not([data-pressed]) .location-kind__name {
  text-decoration: line-through;
}
</style>
