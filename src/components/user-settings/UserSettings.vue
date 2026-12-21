<template>
  <section
    v-for="group in visibleGroups"
    :key="group.id"
    :aria-labelledby="`user-settings-group-${group.id}`"
    data-name="user-settings-group"
    class="tw:py-1"
  >
    <h3
      :id="`user-settings-group-${group.id}`"
      :class="listSubheaderClasses"
      class="tw:m-0 tw:gap-(--ui-control-gap)"
    >
      <UiIcon v-if="group.icon" :name="group.icon" size="sm" />
      {{ groupTitle(group) }}
    </h3>

    <template v-for="setting in store.listByGroup(group.id)" :key="setting.id">
      <UserSettingsOneOfMultiple
        v-if="setting.type === 'oneOfMultiple'"
        :setting="setting"
        :model-value="setting.value"
        @update:model-value="onValueChange({ ...setting, value: $event })"
        inline
      >
        <template #append>
          <UserSettingsFavorite
            :model-value="!!setting.favorite"
            :label="label(setting)"
            @update:model-value="
              onValueChange({ ...setting, favorite: $event })
            "
          />
        </template>
      </UserSettingsOneOfMultiple>

      <UserSettingsBoolean
        v-else-if="setting.type === 'boolean'"
        :setting="setting"
        :model-value="setting.value"
        @update:model-value="onValueChange({ ...setting, value: $event })"
        inline
      >
        <template #append>
          <UserSettingsFavorite
            :model-value="!!setting.favorite"
            :label="label(setting)"
            @update:model-value="
              onValueChange({ ...setting, favorite: $event })
            "
          />
        </template>
      </UserSettingsBoolean>
    </template>
  </section>
</template>

<script setup lang="ts">
import UserSettingsBoolean from './UserSettingsBoolean.vue'
import UserSettingsOneOfMultiple from './UserSettingsOneOfMultiple.vue'
import UserSettingsFavorite from './UserSettingsFavorite.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { listSubheaderClasses } from '@/components/ui/list/classes'
import { UserSettingsItem, useUserSettingsStore } from '@/stores/userSettings'
import { useUserSettingTranslation } from '@/services/useUserSettingTranslation'
import { computed } from 'vue'

const store = useUserSettingsStore()
const { label, groupTitle } = useUserSettingTranslation()

const visibleGroups = computed(() =>
  store.groups.filter((group) => store.listByGroup(group.id).length > 0),
)

const onValueChange = (item: UserSettingsItem) => {
  store.add(item)
}
</script>
