<template>
  <UiLayout class="weboc-layout">
    <UiMain id="main">
      <div class="tw:h-full">
        <Suspense>
          <router-view :hasAppBar="false" :hasSideBar="false" />
        </Suspense>
      </div>
    </UiMain>
  </UiLayout>
</template>

<script setup lang="ts">
import UiLayout from '@/components/ui/layout/UiLayout.vue'
import UiMain from '@/components/ui/layout/UiMain.vue'

import { useCustomStyleSheet } from '@/services/useCustomStyleSheet'

useCustomStyleSheet()
</script>

<style scoped>
html,
body {
  margin: 0px;
  overflow: hidden;
  height: 100%;
}

.weboc-layout {
  height: 100%;
  overflow: hidden;
}
</style>
