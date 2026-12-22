<template>
  <div style="height: 240px">
    <UiSplitView label="Resize side panel" :default-size="300">
      <UiSheet data-testid="main" @vue:updated="updates++">Map</UiSheet>
      <template #side>
        <UiSheet data-testid="side" @vue:updated="updates++">
          Side panel
        </UiSheet>
      </template>
    </UiSplitView>
  </div>
</template>

<script setup lang="ts">
/**
 * The split in a compiled template, like in the app: unlike the slots of a
 * render function, Vue can tell that these did not change. Counts the updates
 * of the panes on `window.paneUpdates`.
 */
import UiSheet from '../card/UiSheet.vue'
import UiSplitView from './UiSplitView.vue'

let updates = 0
Object.defineProperty(globalThis, 'paneUpdates', {
  configurable: true,
  get: () => updates,
})
</script>
