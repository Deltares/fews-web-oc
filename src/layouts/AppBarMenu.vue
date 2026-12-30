<template>
  <UiMenu>
    <!-- Both marks on the side away from the button before this one -->
    <UiMenuTrigger
      icon
      class="tw:[&_[data-name=ui-count-badge]]:-end-1 tw:[&_[data-name=ui-count-badge]]:top-0 tw:[&_[data-testid=status-unavailable]]:start-auto tw:[&_[data-testid=status-unavailable]]:-end-1"
      :aria-label="t('layout.more')"
      :title="t('layout.more')"
      :aria-description="status?.description"
      :data-active="items.some((item) => item.active) ? '' : undefined"
    >
      <UiIcon name="mdi-dots-vertical" />
      <!-- What the panels in the menu have to tell, without opening it -->
      <SidePanelStatusMarks :status="status" />
    </UiMenuTrigger>
    <UiMenuContent align="end">
      <template v-if="showTime">
        <UiMenuItem @select="emit('open-time')">
          <UiIcon :name="periodIcon" /><span class="tw:whitespace-nowrap">{{
            t('timeControl.title')
          }}</span>
          <TimeControlStatus
            is-in-menu
            class="tw:ms-auto tw:ps-2 tw:text-(--ui-muted)"
          />
        </UiMenuItem>
        <UiMenuSeparator />
      </template>
      <template v-if="items.length">
        <UiMenuItem
          v-for="item in items"
          :key="item.id"
          :aria-current="item.active ? 'true' : undefined"
          class="tw:aria-current:text-(--ui-active-text)"
          :aria-description="item.status?.description"
          @select="item.select()"
        >
          <UiIcon :name="item.icon" />{{ item.title
          }}<SidePanelStatusMarks :status="item.status" inline />
        </UiMenuItem>
        <UiMenuSeparator />
      </template>
      <UiMenuItem @select="emit('open-settings')">
        <UiIcon name="mdi-cog-outline" />{{ t('userSettings.settings') }}
      </UiMenuItem>
      <template v-if="account">
        <UiMenuItem v-if="account.requiresLogin.value" @select="account.login">
          <UiIcon name="mdi-login" />{{ t('auth.signIn') }}
        </UiMenuItem>
        <UiMenuItem v-else @select="account.logout">
          <UiIcon name="mdi-logout" />{{ t('auth.signOut') }}
          <span
            v-if="!account.hideUserIdentity && account.name.value"
            class="tw:ms-auto tw:ps-4 tw:min-w-0 tw:truncate tw:text-(--ui-muted)"
            >{{ account.name.value }}</span
          >
        </UiMenuItem>
      </template>
    </UiMenuContent>
  </UiMenu>
</template>

<script setup lang="ts">
/**
 * The menu at the end of the app bar on small screens, with everything that
 * has no room in the bar: the time (phones), the side panels of the view,
 * the settings and the account.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SidePanelStatusMarks from '@/components/sidepanel/SidePanelStatusMarks.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuSeparator,
  UiMenuTrigger,
} from '@/components/ui/menu'
import { configManager } from '@/services/application-config'
import { useAccount } from '@/services/useAccount'
import { useSelectedPeriodLabel } from '@/services/useSelectedPeriodLabel'
import { combineStatuses } from '@/services/useSidePanelStatus'
import TimeControlStatus from '@/components/time-control/TimeControlStatus.vue'
import type { AppBarMenuItem } from './appBarMenu'

const props = defineProps<{ items: AppBarMenuItem[]; showTime?: boolean }>()
const emit = defineEmits<{ 'open-time': []; 'open-settings': [] }>()

const { t } = useI18n()
const { icon: periodIcon } = useSelectedPeriodLabel()
const account = configManager.authenticationIsEnabled ? useAccount() : undefined
const status = computed(() =>
  combineStatuses(props.items.flatMap((item) => item.status ?? [])),
)
</script>
