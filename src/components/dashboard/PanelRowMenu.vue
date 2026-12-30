<template>
  <!-- Always there to be measured, and out of sight without entries -->
  <div v-if="row && panel" ref="place" class="panel-row-menu">
    <UiMenu v-model:open="row.isMenuOpen.value" @open-change="onOpenChange">
      <MenuTrigger>
        <template #render="{ props: triggerProps }">
          <UiIconButton
            v-bind="triggerProps"
            icon="mdi-dots-vertical"
            :label="t('dashboard.morePanelButtons', { name: panel.name.value })"
            :size="size"
            data-testid="panel-row-menu"
          />
        </template>
      </MenuTrigger>
      <UiMenuContent class="panel-row-menu__content">
        <template v-for="entry in row.entries.value" :key="entry.id">
          <!-- A long list has a search field, as it has in the row -->
          <UiMenuItem
            v-if="isLong(entry)"
            :disabled="entry.disabled"
            @select="() => void (pending = () => openSearch(entry))"
          >
            <UiIcon v-if="entry.icon" :name="entry.icon" />
            <span class="tw:flex-1">
              {{ entry.name }}
              <span class="tw:text-(--ui-muted)">{{ chosenName(entry) }}</span>
            </span>
            <UiIcon name="mdi-magnify" size="sm" color="muted" />
          </UiMenuItem>
          <UiMenuSub v-else-if="entry.choices">
            <UiMenuSubTrigger :disabled="entry.disabled">
              <span class="panel-row-menu__choice">
                <UiIcon v-if="entry.icon" :name="entry.icon" />
                <span>
                  {{ entry.name }}
                  <span v-if="chosenName(entry)" class="tw:text-(--ui-muted)">
                    {{ chosenName(entry) }}
                  </span>
                </span>
              </span>
            </UiMenuSubTrigger>
            <UiMenuSubContent class="panel-row-menu__content">
              <UiMenuRadioGroup
                :value="entry.chosen ?? ''"
                @value-change="(value: string) => entry.choose?.(value)"
              >
                <UiMenuRadioItem
                  v-for="choice in entry.choices"
                  :key="choice.value"
                  :value="choice.value"
                  :disabled="choice.disabled"
                >
                  {{ choice.name }}
                </UiMenuRadioItem>
              </UiMenuRadioGroup>
            </UiMenuSubContent>
          </UiMenuSub>
          <UiMenuItem
            v-else-if="entry.action"
            :disabled="entry.disabled"
            @select="() => void (pending = entry.action)"
          >
            <UiIcon v-if="entry.icon" :name="entry.icon" />
            <span class="tw:flex-1">{{ entry.name }}</span>
            <template v-if="entry.isOn">
              <UiIcon name="mdi-check" size="sm" color="muted" />
              <span class="tw:sr-only">{{ t('dashboard.isOn') }}</span>
            </template>
          </UiMenuItem>
          <MenuGroup v-else>
            <MenuGroupLabel class="panel-row-menu__text">
              <UiIcon v-if="entry.icon" :name="entry.icon" size="sm" />
              {{ entry.name }}
            </MenuGroupLabel>
          </MenuGroup>
        </template>
      </UiMenuContent>
    </UiMenu>
    <!-- Only its options are seen, below the button of the menu -->
    <UiSelect
      v-if="searched"
      v-model:open="isSearchOpen"
      class="panel-row-menu__search"
      style="--ui-select-width: 0px"
      searchable
      :aria-label="searched.name"
      :items="searchItems"
      :model-value="searched.chosen ?? null"
      @update:model-value="onSearched"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * The menu at the end of the toolbar of a dashboard panel, with the parts of
 * the row that do not fit, see `usePanelRow`.
 */
import { MenuGroup, MenuGroupLabel, MenuTrigger } from '@ui-sdk/vue/menu'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { UiButtonSize } from '@/components/ui/button/variants'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuRadioGroup,
  UiMenuRadioItem,
  UiMenuSub,
  UiMenuSubContent,
  UiMenuSubTrigger,
} from '@/components/ui/menu'
import UiSelect, {
  type UiSelectValue,
} from '@/components/ui/select/UiSelect.vue'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { type PanelMenuEntry, usePanelRow } from '@/services/usePanelRow'

withDefaults(defineProps<{ size?: UiButtonSize }>(), { size: 'md' })

const row = usePanelRow()
const panel = useDashboardPanel()
const { t } = useI18n()

const place = useTemplateRef<HTMLElement>('place')
watch(
  place,
  (element) => {
    if (row) row.menu.value = element
  },
  { flush: 'post' },
)

// After the menu has given the focus back: what it opens takes the focus
let pending: (() => void) | undefined
function onOpenChange(open: boolean) {
  if (open) return
  void nextTick(() => {
    const action = pending
    pending = undefined
    action?.()
  })
}

// ---- A list that is too long to look through ----
const SEARCH_FROM = 10
const isLong = ({ choices = [] }: PanelMenuEntry) =>
  choices.length >= SEARCH_FROM
const searchedId = ref<string>()
const isSearchOpen = ref(false)
const searched = computed(() =>
  row?.entries.value.find(({ id }) => id === searchedId.value),
)
const searchItems = computed(() =>
  (searched.value?.choices ?? []).map(({ name, ...choice }) => ({
    ...choice,
    label: name,
  })),
)
// It came out of the menu, so the list is gone and must not open by itself
watch(searched, (entry) => {
  if (entry) return
  isSearchOpen.value = false
  searchedId.value = undefined
})
async function openSearch({ id }: PanelMenuEntry) {
  searchedId.value = id
  await nextTick()
  isSearchOpen.value = true
}
function onSearched(value: UiSelectValue) {
  if (typeof value === 'string') searched.value?.choose?.(value)
}
watch(isSearchOpen, (isOpen) => {
  if (isOpen) return
  // Its own button is out of sight and can't have the focus
  requestAnimationFrame(() => {
    if (isSearchOpen.value) return
    const { activeElement } = document
    const isLost =
      !activeElement ||
      activeElement === document.body ||
      !!activeElement.closest('.panel-row-menu__search')
    searchedId.value = undefined
    if (isLost) place.value?.querySelector('button')?.focus()
  })
})

function chosenName({ choices, chosen }: PanelMenuEntry): string | undefined {
  return choices?.find(({ value }) => value === chosen)?.name
}
</script>

<style>
/* The row of a dashboard panel, see usePanelRow */
[data-panel-row] {
  /* Until there is known to be room for more, see widenButtons */
  --ui-bar-button-width: var(--ui-control-height-sm);

  position: relative;
  flex-wrap: nowrap !important;
}

/* Only in a row that is measured, else there is no menu */
.panel-row-part {
  display: contents;
}

.panel-row-menu {
  display: none;
}

[data-panel-row] :is(.panel-row-part, .panel-row-menu) {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--ui-control-gap);
}

[data-panel-row] .panel-row-menu {
  position: relative;
}

[data-panel-row] .panel-row-part:empty {
  display: none;
}

[data-panel-row] [data-row-keep] {
  box-sizing: border-box !important;
}

[data-panel-row] .dashboard-panel-title--collapsible {
  flex: 1000 1 0% !important;
}

/* A part that is shortened before it goes into the menu */
[data-panel-row] .panel-row-part[data-row-keep] {
  flex: 0 var(--row-shrink, 1) auto;
}

.panel-row-part[data-row-keep] > * {
  min-width: 0;
}

/* The row has a space before them, or something that grows */
[data-panel-row] .dashboard-panel-actions {
  margin-inline-start: 0;
}

/* Out of the row, below the button of the menu: what a part opens comes there.
   It hangs to the start, where it makes nothing scroll. */
[data-panel-row] [data-row-place] {
  position: absolute;
  inset-block: 0;
  inset-inline-end: 0;
}

[data-panel-row] [data-row-place='menu'] {
  visibility: hidden;
}

[data-row-place='menu'] [popover] {
  visibility: visible;
}

.panel-row-menu__search {
  position: absolute;
  inset: 0;
  visibility: hidden;
}

.panel-row-menu__search [popover] {
  visibility: visible;
  max-width: min(20rem, calc(100vw - 16px));
}

.panel-row-menu__content {
  max-width: min(20rem, calc(100vw - 16px));
}

.panel-row-menu__choice {
  display: flex;
  align-items: center;
  gap: var(--ui-control-gap);
}

.panel-row-menu__text {
  display: flex;
  align-items: center;
  gap: var(--ui-control-gap);
  min-height: var(--ui-item-height);
  padding-inline: var(--ui-control-px);
  color: var(--ui-muted);
}
</style>
