<template>
  <!--
    Tooltips as the WebOC uses them: on an icon button (activator slot) and on
    plain text (the v-tooltip directive). On a touch screen a long press opens
    them, see tooltipTouch.ts.
  -->
  <div class="d-flex ga-8 pa-12">
    <v-tooltip text="Refresh the data" location="bottom">
      <template #activator="{ props }">
        <v-btn
          v-bind="props"
          icon="mdi-refresh"
          aria-label="Refresh"
          @click="clicks++"
        />
      </template>
    </v-tooltip>
    <!-- A disabled tooltip, as TimeControlMenu has on small screens -->
    <v-tooltip text="Not shown" location="bottom" disabled>
      <template #activator="{ props }">
        <v-btn v-bind="props" @click="clicks++">Open time</v-btn>
      </template>
    </v-tooltip>
    <span v-tooltip:bottom="'Last updated 5 minutes ago'" data-testid="status">
      Status
    </span>
    <output data-testid="clicks">{{ clicks }}</output>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const clicks = ref(0)
</script>
