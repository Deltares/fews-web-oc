<template>
  <!-- In a panel it is always there: what goes in and out of it must not wait
       for it, or the button that has the focus is gone before it can go along -->
  <header
    v-if="framed || panel"
    v-show="framed || isInPanelBar"
    ref="header"
    class="weboc-pane-header spatial-map-header"
    :class="
      isInPanelBar && [
        toolbarClasses('surface-light', false),
        'spatial-map-header--panel',
      ]
    "
  />
  <MapComponent
    :bounds="startBox"
    :map-style="mapStyle"
    :layer-name="layerName"
    :layer-capabilities="layerCapabilities"
    :show-attribution="!framed"
    :in-scrolling-page="panel?.inColumn.value"
  >
    <slot name="map" />
    <AnimatedRasterLayer
      v-if="layerKind === LayerKind.Static && showLayer && layerOptions"
      v-model:isLoading="isLoading"
      ref="rasterLayer"
      :layer="layerOptions"
      :opacity="isKeptShown ? 0 : pictureOpacity"
      :key="`layer-${layerOptions.name}`"
      :layerId="mapIds.wms.layer"
      :sourceId="mapIds.wms.source"
      :enableDoubleClick="settings.wmsLayer.doubleClickAction"
      @doubleclick="onCoordinateClick"
      @drawn="onDrawn"
      @request="onPictureRequest"
      @failed="onFailed"
    />
    <AnimatedRasterLayer
      v-if="keptLayer && showLayer && layerKind === LayerKind.Static"
      ref="keptRasterLayer"
      :layer="keptLayer"
      :opacity="isKeptShown ? 1 : 0"
      :layerId="mapIds.wms.keptLayer"
      :sourceId="mapIds.wms.keptSource"
      :paused="isKeptPaused"
      @drawn="onKeptDrawn"
      @request="onKeptRequest"
      @failed="onKeptFailed"
    />
    <!-- With a context of its own, each change makes the layer anew. That costs
         a request for the capabilities, the legend and the velocities, but
         then no answer to an earlier choice can be drawn -->
    <AnimatedStreamlineRasterLayer
      v-if="layerKind === LayerKind.Streamline && showLayer && layerOptions"
      v-model:isLoading="isLoading"
      :key="`streamline-layer-${retries}-${layerOptions.taskRunId ?? ''}-${elevationBounds}-${independentContext ? JSON.stringify(layerOptions) : layerOptions.name}`"
      @drawn="onDrawn"
      @failed="onFailed"
      :layerOptions="layerOptions"
      :hasElevation="layerHasElevation"
      :streamlineOptions="layerCapabilities?.animatedVectors"
      :layerId="mapIds.wms.layer"
      :enableDoubleClick="settings.wmsLayer.doubleClickAction"
      :paused="panel?.hidden.value || isPictureHidden"
      @doubleclick="onCoordinateClick"
    />
    <MapThemeProvider
      v-if="
        currentColourScale ||
        legendPending ||
        crossedLevels.length ||
        pointText ||
        legendRun
      "
      class="tw:contents"
    >
      <MapLegend
        v-model:selectedLevels="warningLevelsStore.selectedWarningLevelIds"
        :colourMap="currentColourScale?.colourMap"
        :title="currentColourScale?.name"
        :heading="legendHeading"
        :swatches="legendSwatches"
        :note="legendNote"
        :age="legendAge"
        :run="legendRun"
        :runNote="legendRunNote"
        :runSaidAbove="!!runPlate && isPlateIn"
        :hasRunSelect="hasRunSelect"
        @room="legendRoom = $event"
        :pending="legendPending"
        @retry="retryLegend"
        :caption="streamlinesCaption"
        :useGradients="currentColourScale?.useGradients"
        :levels="crossedLevels"
        :canSelectLevels="thresholdKey?.canSelect"
        :hiddenKinds="hiddenKindsHere"
        :isPicture="independentContext"
        :bottom="offsetBottomControls"
        :slider="legendSlider"
        :isLow="isLow"
        :canBeBesideSlider="isLow && hasTimeSlider"
        @sliderStart="sliderStart = $event"
        :hasReadout="!!pointText"
        :isReadoutPending="isPointPending"
        :readoutSubject="pointSubject"
        :mark="pointMark"
      >
        <template v-if="pointText" #readout>
          <PointReadout
            :text="pointText"
            :hasFailed="pointState?.status === 'failed'"
            :canOpenChart="!isPointInChart"
            @close="point = undefined"
            @retry="retryPoint"
            @openChart="openPointChart"
          />
        </template>
      </MapLegend>
    </MapThemeProvider>
    <MapPointPicker
      v-if="!independentContext"
      :enabled="canReadPoint && showLayerControls && !isKeptShown"
      :point="pointText && !isPointInChart ? point : undefined"
      :areLocationsClickable="settings.locationsLayer.singleClickAction"
      :isInUse="(place) => mapTools?.isUsedAt(place) ?? false"
      :spoken="pointText?.spoken ?? ''"
      :quiet="isAnyTimeBusy"
      @pick="pickPoint"
      @undo="point = formerPoint"
    />
    <SelectedCoordinateLayer
      :coordinate="selectedCoordinate"
      @coordinate-moved="onCoordinateMoved"
    />
    <LocationsLayer
      v-if="hasLocations"
      ref="locationsLayer"
      :showLocations="showLocationsLayer"
      :locationsGeoJson="geojson"
      :selectedLocationIds="selectedLocationIds"
      :hiddenLocationCategories="hiddenKindsHere"
      :thresholdFilter="locationThresholdFilter"
      :hideOthers="warningLevelsStore.hideOthers"
      :settings="settings.locationsLayer"
      @click="onLocationClick"
      @drawn="onLocationsDrawn"
    />
    <!-- Not in a picture, which nobody can point at -->
    <LocationCard
      v-if="hasLocations && !independentContext"
      :enabled="showLayerControls && !mapTools?.isDrawing"
      :canOpen="settings.locationsLayer.singleClickAction"
      :geojson="geojson"
      :drawnIds="drawnLocationIds"
      :selectedIds="selectedLocationIds"
      :thresholdKey="thresholdKey"
      :asked="askedLocation"
      :findAt="(place, slack) => locationsLayer?.findAt(place, slack)"
      :isInUse="(place) => mapTools?.isUsedAt(place) ?? false"
      @open="openLocation"
    />
    <ShowOnMap
      :request="shownByBar ?? shownLocation"
      :geojson="geojson"
      :settings="settings.locationsLayer"
    />
    <CoordinateSelectorMarker
      v-if="workflowsStore.isSelectingCoordinate"
      v-model:coordinate="workflowsStore.coordinate"
    />
    <OverlayLayer
      v-for="overlay in visibleOverlays"
      :key="overlay.id"
      :overlay="overlay"
    />
    <MapExtentControl
      ref="extentControl"
      :viewId="nodeId ?? layerName"
      :nodeBox="nodeBox"
      :layerBox="layerBox"
      :isLayerLoading="layerState === 'loading'"
      :geojson="geojson"
      @hint="extentHint = $event"
    />
    <MapToolsControl ref="mapTools" :docked="toolsDocked" />
    <MapToolbarTools
      v-if="mapHeader && !isInPanelBar"
      v-model:docked="toolsDocked"
      :target="mapHeader"
    />
    <!-- Keep the map injection context when docking controls above the map. -->
    <Teleport :to="mapHeader" :disabled="!mapHeader">
      <component
        :is="mapHeader ? 'div' : MapThemeProvider"
        ref="controls"
        class="mapcomponent__controls-container"
        :class="{ 'mapcomponent__controls-container--phone': phoneControls }"
      >
        <template v-if="panel">
          <DashboardPanelTitle
            v-if="mapHeader || !isPanelTitleVisible"
            :shown-name="shownLayerTitle"
            :valid-time="shownLayerTime"
            :side="isKeptShown ? 'B' : undefined"
            :full-time-from="840"
            collapsible
          />
          <!-- Over the map the name is a control like the others -->
          <ControlChip v-else class="mapcomponent__panel-title">
            <DashboardPanelTitle
              :shown-name="shownLayerTitle"
              :valid-time="shownLayerTime"
              :side="isKeptShown ? 'B' : undefined"
              :full-time-from="840"
            />
          </ControlChip>
        </template>
        <BoundingBoxControl
          v-if="workflowsStore.isDrawingBoundingBox"
          v-model:active="workflowsStore.isDrawingBoundingBox"
          v-model:boundingBox="workflowsStore.boundingBox"
        />
        <CoordinateSelectorControl
          v-else-if="workflowsStore.isSelectingCoordinate"
          v-model:active="workflowsStore.isSelectingCoordinate"
          :coordinate="workflowsStore.coordinate"
        />
        <ControlChip
          v-if="phoneControls && panel && !mapHeader && !hidePanelActions"
        >
          <DashboardPanelActions />
        </ControlChip>
        <MapControlsBar :phone="phoneControls" :inToolbar="isInPanelBar">
          <template v-if="showLayerControls" #overlays>
            <OverlayInformationPanel v-if="hasOverlays && !isLayerOneButton">
              <OverlayPanel
                v-model:overlays="overlays"
                :layer="layerCapabilities"
                :capabilities="staticCapabilities"
              />
            </OverlayInformationPanel>
          </template>
          <template v-if="showLayerControls" #layer>
            <PanelRowPart
              v-if="layerCapabilities"
              part="selection"
              :entries="layerEntries"
              :stays="isSameName(shownLayerTitle, panel?.name.value)"
              :keep="KEEP_LAYER_PX"
            >
              <InformationPanel
                ref="informationPanel"
                :layerName="layerName"
                :groupId="groupId"
                :isLoading="isLoading"
                :currentTime="selectedDate"
                :layerCapabilities="layerCapabilities"
                :phone="!!phoneControls"
                :summary="isLayerOneButton ? layerSummary : undefined"
                v-model:show-layer="showLayer"
                @changeLayer="onLayerChange"
              >
                <template v-if="phoneControls && canCompare">
                  <UiDivider />
                  <div class="tw:px-(--ui-control-px) tw:py-2">
                    <KeepPictureButton
                      inSheet
                      :reason="keepReason"
                      @keep="keepFromSheet"
                    />
                  </div>
                </template>
                <template v-if="canSelectEnsemble">
                  <UiDivider />
                  <EnsemblesPanel
                    data-layer-setting="member"
                    v-model="ensembleSelection"
                    :ensembles="ensembles"
                  />
                </template>
                <template v-if="aggregations.length > 0">
                  <UiDivider />
                  <AggregationPanel
                    data-layer-setting="period"
                    v-model="selectedAggregationLabel"
                    v-model:active="doShowAggregated"
                    :items="aggregations"
                  />
                </template>
                <template v-if="layerOptions">
                  <UiDivider />
                  <ColourPanel
                    v-model="currentColourScale"
                    :items="currentColourScales"
                  />
                </template>
                <template v-if="isLayerOneButton">
                  <TaskRunControl
                    v-model:taskRunId="chosenRunId"
                    :nonCurrentIds="nonCurrentRunIds"
                    :missing="missingRunText"
                    class="tw:m-2"
                    @toggle="toggleTaskRun"
                    @pickCurrent="onPickCurrentRun"
                  />
                  <template v-if="hasOverlays">
                    <UiDivider />
                    <OverlayPanel
                      v-model:overlays="overlays"
                      :layer="layerCapabilities"
                      :capabilities="staticCapabilities"
                      :title="t('wms.overlays')"
                    />
                  </template>
                </template>
                <template #chip-append-inner>
                  <StreamlinesButton
                    v-if="canUseStreamlines"
                    :isLoading="isLoading"
                    v-model:layer-kind="layerKind"
                  />
                </template>
                <template v-if="!isLayerOneButton" #chip-append>
                  <div ref="layerSelects" class="tw:flex tw:shrink-0">
                    <template
                      v-if="doShowAggregated && aggregations.length > 0"
                    >
                      <UiDivider vertical />
                      <span class="tw:inline-flex">
                        <AggregationSelect
                          ref="aggregationSelect"
                          v-model="selectedAggregationLabel"
                          :aggregations="aggregations"
                        />
                        <ShortcutBadge shortcut="spatialDisplay.aggregation" />
                      </span>
                    </template>
                    <template v-if="canSelectEnsemble && !phoneControls">
                      <UiDivider vertical />
                      <span class="tw:inline-flex">
                        <EnsembleMemberPicker
                          ref="ensembleMemberPicker"
                          v-model="ensembleSelection"
                          :ensembles="ensembles"
                        />
                        <ShortcutBadge shortcut="spatialDisplay.ensemble" />
                      </span>
                    </template>
                  </div>
                  <template v-if="!phoneControls && canCompare">
                    <UiDivider vertical />
                    <KeepPictureButton
                      :reason="keepReason"
                      @keep="keepPicture"
                    />
                  </template>
                </template>
              </InformationPanel>
            </PanelRowPart>
          </template>
          <template v-if="showLayerControls && isMemberInRow" #member>
            <ControlChip>
              <EnsembleMemberPicker
                ref="ensembleMemberPicker"
                v-model="ensembleSelection"
                :ensembles="ensembles"
                sliding
              />
            </ControlChip>
          </template>
          <template v-if="showLayerControls" #taskRuns>
            <TaskRunControl
              v-if="!isLayerOneButton"
              v-model:taskRunId="chosenRunId"
              :nonCurrentIds="nonCurrentRunIds"
              :warning="runSelectWarning"
              :missing="missingRunText"
              @toggle="toggleTaskRun"
              @pickCurrent="onPickCurrentRun"
            />
          </template>
          <!-- What a filter hides is said at all times -->
          <template #locations="{ filterHost }">
            <LocationsMapBar
              v-model:showLocations="showLocationsLayer"
              v-model:hiddenKinds="hiddenKindsHere"
              :controls="showLocationsControl"
              :locations="locations"
              :geojson="geojson"
              :kinds="locationKinds"
              :selectedLocationIds="selectedLocationIds"
              :thresholdFilter="locationThresholdFilter"
              :thresholdKey="thresholdKey"
              :settings="settings.locationsLayer"
              :phone="phoneControls"
              :named="!layerCapabilities"
              :filterHost="isInPanelBar ? panelFilterHost : filterHost"
              :drawnIds="drawnLocationIds"
              @changeLocationIds="onLocationsChange"
              @ask="onLocationAsked"
              @open="openLocation"
              @show="shownByBar = { locationId: $event }"
            />
          </template>
        </MapControlsBar>
        <ControlChip
          v-if="!phoneControls && panel && !mapHeader && !hidePanelActions"
        >
          <DashboardPanelActions />
        </ControlChip>
      </component>
    </Teleport>
    <!-- Not in the bar, which has one row -->
    <MapThemeProvider v-if="isInPanelBar" class="tw:contents">
      <div ref="panelFilterHost" class="spatial-display__panel-filter" />
    </MapThemeProvider>
    <!-- At the end of the map toolbar, after the map tools -->
    <Teleport v-if="panel && mapHeader && !hidePanelActions" :to="mapHeader">
      <DashboardPanelActions class="spatial-map-header__panel-actions" />
    </Teleport>
    <!-- After the controls of the layer, also for the keyboard -->
    <MapThemeProvider v-if="!independentContext" class="tw:contents">
      <MapStatusLine
        :status="pictureStatus"
        :hint="showLayer && !hasNoData ? extentHint : undefined"
        :note="keptNote"
        :isOtherShown="isKeptShown"
        :top="statusTop"
        :quiet="isAnyTimeBusy"
        :isRetrying="isLayerRequested"
        :run="runPlate"
        :canShowCurrent="taskRunId !== undefined && !isKeptShown"
        :legendRoom="legendRoom"
        @showCurrent="showCurrentRun"
        @placeRun="isPlateIn = $event"
        @retry="onRetry"
        @zoomToLayer="extentControl?.zoomToLayer()"
      >
        <KeptPictureControl
          v-if="keptLayer && showLayer && showLayerControls"
          v-model="isKeptWanted"
          :status="keptStatus"
          :name="keptTitle"
          :isDrawing="mapTools?.isDrawing"
          @drop="dropKept"
          @retry="keptRasterLayer?.retry()"
        />
      </MapStatusLine>
    </MapThemeProvider>
    <ElevationSlider
      v-if="layerHasElevation"
      ref="elevationSlider"
      v-model="currentElevation"
      :key="layerOptions?.name"
      :min-value="minElevation"
      :max-value="maxElevation"
      :ticks="elevationTicks"
      :unit="elevationUnit"
      :style="elevationStyle"
    />
    <!-- Measures where the elevation slider is on a map with room for it -->
    <span
      v-if="layerHasElevation"
      ref="elevationBase"
      class="spatial-display__slider-base"
      aria-hidden="true"
      :style="{ bottom: elevationSliderBottom }"
    />
    <DateTimeSlider
      v-if="showDateTimeSlider"
      v-model:selectedDate="selectedDateOfSlider"
      :dates="times ?? []"
      :now="specifiedTime"
      v-model:doFollowNow="doFollowNow"
      v-model:requestedDate="requestedDate"
      v-model:busy="isTimeBusy"
      v-model:held="isTimeHeld"
      v-model:showSnapshotFrames="showTimeSnapshotFrames"
      class="spatial-display__slider"
      :class="{ 'spatial-display__slider--low': isLow }"
      :style="{ left: sliderStart && `${sliderStart}px` }"
      :isLoading="isLoading"
      :pictureDate="pictureTime"
      :auto-play="!independentContext && settings.wmsLayer.autoPlay"
      :mapKey="layerName"
      :runStart="runStart"
      :dataInfo="dataInfo"
      :announceDataInfo="!!runNotice?.outside && !runPlate"
      :output="runOutput"
      :isCompared="!!keptLayer && showLayer"
      :isOtherShown="isKeptShown"
      @playAbandoned="dropPlayedTime"
      @dataInfoOmitted="isDataInfoOmitted = $event"
    >
      <template #below-track>
        <SnapshotStrip
          v-if="showTimeSnapshotFrames"
          :times="times"
          :selected-date="selectedDate"
          :bounding-box="boundingBox"
          :layer-options="layerOptions"
          @update:selected-date="onSnapshotSelectTime"
          @close="showTimeSnapshotFrames = false"
        />
        <DateTimeSliderValues
          v-else
          :values="maxValuesTimeSeries"
          :colour-scale="currentColourScale ?? null"
          :selected-date="selectedDate"
          :all-members="canSelectEnsemble"
          height="6px"
          class="tw:mb-1"
          style="margin-top: -7px"
        />
      </template>
      <template #after-date><slot name="after-date" /></template>
    </DateTimeSlider>
  </MapComponent>
</template>

<script setup lang="ts">
import DateTimeSliderValues from '@/components/general/DateTimeSliderValues.vue'
import MapComponent from '@/components/map/MapComponent.vue'
import AnimatedStreamlineRasterLayer from '@/components/wms/AnimatedStreamlineRasterLayer.vue'

import {
  ref,
  computed,
  watch,
  watchEffect,
  onScopeDispose,
  shallowRef,
  type ComponentPublicInstance,
  useTemplateRef,
  nextTick,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useCurrentTime } from '@/services/useCurrentTime'
import { formatShortTime, getDataInfo, getRunStart } from '@/lib/time/dataInfo'
import {
  getLegendRun,
  getMissingRunPlate,
  getRunLine,
  getRunPlate,
  type DataText,
} from '@/lib/runs/noticeText'
import type { MissingRun } from '@/lib/runs/missingRun'
import { useRunNotice, type ShownPicture } from '@/services/useRunNotice'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import {
  getExceededTop,
  getLegendHeading,
  getOutsideSwatches,
  hasOtherLabelScale,
} from '@/lib/legend/legendInfo'
import {
  createPinia,
  disposePinia,
  getActivePinia,
  setActivePinia,
} from 'pinia'
import {
  convertBoundingBoxToLngLatBounds,
  useWmsCapabilities,
  useWmsMaxValuesTimeSeries,
} from '@/services/useWms'
import MapLegend from '@/components/wms/MapLegend.vue'
import { useSliderPlacement } from '@/services/useSliderPlacement'
import AnimatedRasterLayer, {
  AnimatedRasterLayerOptions,
} from '@/components/wms/AnimatedRasterLayer.vue'
import KeepPictureButton from '@/components/wms/KeepPictureButton.vue'
import KeptPictureControl from '@/components/wms/KeptPictureControl.vue'
import LocationsMapBar from '@/components/wms/LocationsMapBar.vue'
import ShowOnMap from '@/components/wms/ShowOnMap.vue'
import LocationsLayer from '@/components/wms/LocationsLayer.vue'
import SelectedCoordinateLayer from '@/components/wms/SelectedCoordinateLayer.vue'
import InformationPanel from '@/components/wms/panel/InformationPanel.vue'
import OverlayInformationPanel from '@/components/wms/panel/OverlayInformationPanel.vue'
import AggregationPanel from '@/components/wms/panel/AggregationPanel.vue'
import EnsemblesPanel from '@/components/wms/panel/EnsemblesPanel.vue'
import AggregationSelect from '@/components/wms/panel/AggregationSelect.vue'
import EnsembleMemberPicker from '@/components/wms/panel/EnsembleMemberPicker.vue'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import { useSpatialDisplayShortcuts } from '@/services/useShortcut/spatialDisplay'
import ColourPanel from '@/components/wms/panel/ColourPanel.vue'
import { useReportMapTime } from '@/services/useReportMapTime'
import { useScreenshotState } from '@/services/useScreenshotState'
import OverlayPanel from '@/components/wms/panel/OverlayPanel.vue'
import ElevationSlider from '@/components/wms/ElevationSlider.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import BoundingBoxControl from '@/components/map/BoundingBoxControl.vue'
import MapControlsBar from '@/components/map/MapControlsBar.vue'
import MapToolsControl from '@/components/map/MapToolsControl.vue'
import MapToolbarTools from '@/components/map/MapToolbarTools.vue'
import StreamlinesButton from '@/components/wms/panel/StreamlinesButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import TaskRunControl from '@/components/wms/TaskRunControl.vue'
import debounce from 'lodash-es/debounce'
import { isEqual } from 'lodash-es'
import { useUserSettingsStore } from '@/stores/userSettings'
import {
  LngLat,
  type MapLayerMouseEvent,
  type MapLayerTouchEvent,
} from 'maplibre-gl'
import type { BoundingBox, Layer, Style } from '@deltares/fews-wms-requests'
import type {
  Location,
  TimeSeriesGridMaxValuesFilter,
} from '@deltares/fews-pi-requests'
import { LayerKind } from '@/lib/streamlines'
import {
  getScaleId,
  provideColourScalesStore,
  useColourScalesStore,
} from '@/stores/colourScales'
import { useLowLayout } from '@/services/useLowLayout'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useHiddenLocationKinds } from '@/services/useHiddenLocationKinds'
import type { ShowOnMapRequest } from '@/services/useShowOnMap'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useWorkflowsStore } from '@/stores/workflows'
import CoordinateSelectorMarker from '@/components/wms/CoordinateSelectorMarker.vue'
import CoordinateSelectorControl from '@/components/map/CoordinateSelectorControl.vue'
import MapThemeProvider from '@/components/map/MapThemeProvider.vue'
import { FeatureCollection, Geometry } from 'geojson'
import type { LocationThresholdFilter } from '@/lib/map'
import { getLayerSummary } from '@/lib/map/layerSummary'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import OverlayLayer from '@/components/wms/OverlayLayer.vue'
import { useColourScales } from '@/services/useColourScales'
import {
  hasProvidedSelectedDate,
  useIsProvidedDateBusy,
  useSelectedDate,
} from '@/services/useSelectedDate'
import { useDisplayTime } from '@/services/useDisplayTime'
import { useBaseMap } from '@/services/useBaseMap'
import { isInDatesRange } from '@/lib/date'
import { roundCoordinateToString } from '@/lib/coordinates'
import { getLocationKinds, getLocationWithChilds, mapIds } from '@/lib/map'
import { createLocationToChildrenMap } from '@/lib/topology/locations'
import { configManager } from '@/services/application-config'
import { useSelectedElevation } from '@/services/useSelectedElevation'
import { clamp } from '@/lib/utils/math'
import { useAggregations } from '@/services/useAggregations'
import { provideLayerOrder } from '@/services/useLayerOrder'
import { useOverlays } from '@/services/useOverlays'
import { useWmsEnsembles } from '@/services/useWmsEnsembles'
import MapExtentControl from '@/components/map/MapExtentControl.vue'
import LocationCard from '@/components/map/LocationCard.vue'
import MapPointPicker from '@/components/map/MapPointPicker.vue'
import PointReadout from '@/components/wms/PointReadout.vue'
import type { AskedLocation } from '@/services/usePointedLocation'
import { usePointReadout } from '@/services/usePointReadout'
import MapStatusLine from '@/components/wms/MapStatusLine.vue'
import type { LegendRoom } from '@/lib/map/legendRoom'
import { toValidBox, type ExtentHint } from '@/lib/map/extent'
import type { LayerState } from '@/lib/map/pictureStatus'
import { useKeptPicture } from '@/services/useKeptPicture'
import { fetchRunOfLayer } from '@/services/useKeptPicture/fetchRunOfLayer'
import { useMapPicture } from '@/services/useMapPicture'
import { unrefElement, useElementSize } from '@vueuse/core'
import SnapshotStrip from '@/components/spatialdisplay/SnapshotStrip.vue'
import { useSearchContext } from '@/stores/searchContext'
import ControlChip from '@/components/wms/ControlChip.vue'
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import { toolbarClasses } from '@/components/ui/toolbar/classes'
import type { PanelMenuEntry } from '@/services/usePanelRow'
import { useMapPanelBar } from '@/services/useMapPanelBar'
import DashboardPanelTitle from '@/components/dashboard/DashboardPanelTitle.vue'
import DashboardPanelActions from '@/components/dashboard/DashboardPanelActions.vue'
import { isSameName, useDashboardPanel } from '@/services/useDashboardPanel'

interface ElevationWithUnitSymbol {
  units?: string
  lowerValue?: number
  upperValue?: number
  unitSymbol: string
}

interface Props {
  layerName?: string
  times?: Date[]
  timesDefault?: Date
  layerCapabilities?: Layer
  layerState?: LayerState
  /** The chosen run is not there, and the map shows the current one */
  missingRun?: MissingRun
  /** The capabilities of the layer are asked for now */
  isLayerRequested?: boolean
  /** The node has a grid, also when the name of its layer is not known */
  expectsLayer?: boolean
  nodeId?: string
  elevation?: number
  locations?: Location[]
  geojson: FeatureCollection<Geometry, Location>
  locationThresholdFilter?: LocationThresholdFilter
  /** The threshold levels of the node, with the icons they have on the map */
  thresholdKey?: ThresholdKey
  /** The location the user asked for elsewhere, as in the overview */
  shownLocation?: ShowOnMapRequest
  locationIds?: string
  latitude?: string
  longitude?: string
  groupId?: string
  boundingBox?: BoundingBox
  settings: ComponentSettings['map']
  independentContext?: boolean
  reportTime?: Date
  /**
   * In a dashboard panel: something else has taken the place of the map and
   * shows the buttons of the panel
   */
  hidePanelActions?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  layerName: '',
  layerState: 'ready',
  filterIds: () => [],
})

const emit = defineEmits([
  'changeLocationIds',
  'coordinateClick',
  'changeLayer',
  'update:elevation',
  'update:ensembleSelection',
  'update:currentTime',
  'locationsDrawn',
  'retryLayer',
])

const { t, locale } = useI18n()
// The map of a dashboard panel says which panel it is. A map with a context
// of its own, such as the one for a screenshot, is not the panel.
const panel = props.independentContext ? null : useDashboardPanel()

const controls = useTemplateRef<HTMLElement | ComponentPublicInstance>(
  'controls',
)
const header = ref<HTMLElement>()
const {
  isInPanelBar,
  phoneControls,
  filterHost: panelFilterHost,
  filterHeight,
} = useMapPanelBar({ panel, controls, header })
const framed = computed(
  () =>
    !phoneControls.value && userSettings.get('ui.layout')?.value === 'framed',
)
/** The place of the controls above the map, while they are not over it */
const mapHeader = computed(() =>
  framed.value || isInPanelBar.value ? header.value : undefined,
)
const hasLowLayout = useLowLayout()
/** Not in a picture, which has a size of its own, nor in a dashboard panel */
const isLow = computed(
  () => hasLowLayout.value && !props.independentContext && !panel,
)

const debouncedSetLayerOptions = debounce(setLayerOptions, 240, {
  leading: true,
  trailing: true,
})

const chosenRunId = defineModel<string>('taskRunId')
/** The run that the map shows, undefined for the current one */
const taskRunId = computed(() =>
  props.missingRun ? undefined : chosenRunId.value,
)
const { toggleTaskRun } = useTaskRunSelection(chosenRunId, {
  onPickCurrent: onPickCurrentRun,
  isKept: !props.independentContext,
  getShownId: () => taskRunId.value,
  fetchCurrentRun: fetchRunOfPicture,
  getPicture: getPictureOfRun,
  isKeptShown: () => isKeptShown.value,
})
const renewal = ref(0)
watch(
  () => props.layerCapabilities,
  () => renewal.value++,
  { flush: 'sync' },
)
function getPictureOfRun() {
  if (props.layerState === 'loading') return undefined
  const { nodeId, layerName } = props
  const key = JSON.stringify([nodeId, layerName, runStart.value?.getTime()])
  return { key, renewal: renewal.value }
}
/** Not one that is newer than the picture, which is not renewed yet */
async function fetchRunOfPicture() {
  const run = props.nodeId
    ? await fetchRunOfLayer(baseUrl, props.nodeId, props.layerName)
    : undefined
  const start = runStart.value?.getTime()
  return start === undefined || start === run?.timeZeroTimestamp
    ? run
    : undefined
}

const currentElevation = useSelectedElevation()
const minElevation = ref<number>(-Infinity)
const maxElevation = ref<number>(Infinity)
const elevationTicks = ref<number[]>()
const elevationUnit = ref('')

const {
  ensembles,
  selection: ensembleSelection,
  canSelectEnsemble,
} = useWmsEnsembles(() => props.layerCapabilities)

watch(ensembleSelection, () => setLayerOptions())

// A map with a time slider of its own starts at the time of the URL
const {
  selectedDate: selectedDateOfSlider,
  doFollowNow,
  requestedDate,
  isBusy: isTimeBusy,
  isHeld: isTimeHeld,
  holdTime,
  chooseTime,
  dropPlayedTime,
  goToNearest,
  releaseTime,
} = useDisplayTime(!props.independentContext && !hasProvidedSelectedDate())
// Set follow now to false when a task run is selected because taskRun data is typically historical data,
// so it doesn't make sense to follow now. The same for the next node, which starts to follow now.
// A map that opens with a run first follows, as it has no time yet to stay at.
let isHoldWanted = taskRunId.value !== undefined
function holdTimeOfRun() {
  if (!isHoldWanted || !selectedDateOfSlider.value) return
  isHoldWanted = false
  holdTime()
}
holdTimeOfRun()
watch(selectedDateOfSlider, holdTimeOfRun)
watch([taskRunId, () => props.nodeId, () => props.layerName], ([id]) => {
  isHoldWanted = id !== undefined
  if (isHoldWanted) holdTimeOfRun()
  else if (props.missingRun) releaseTime()
})

const locationToChildrenMap = computed(() =>
  createLocationToChildrenMap(props.locations ?? []),
)

// A map with a context of its own does not change that of the page behind it
if (!props.independentContext) {
  const searchContext = useSearchContext()
  watch(
    () => props.locations,
    (locations) => searchContext.setLocations(locations ?? []),
    { immediate: true },
  )
}

const { selectedDate, dateTimeSliderEnabled } = useSelectedDate(
  selectedDateOfSlider,
  !props.independentContext,
)
const showTimeSnapshotFrames = ref(false)

function onSnapshotSelectTime(date: Date): void {
  requestedDate.value = undefined
  doFollowNow.value = false
  selectedDateOfSlider.value = date
  chooseTime()
}

watch(selectedDate, () => {
  emit('update:currentTime', selectedDate.value)
})

const showDateTimeSlider = computed(() => {
  return (
    dateTimeSliderEnabled.value &&
    props.times?.length &&
    !(props.layerCapabilities?.completelyMissing ?? false)
  )
})

watch(
  () => props.times,
  (times) => {
    // The chosen time is still there when a next try succeeds
    if (props.layerState === 'failed') return
    // After a layer without times there is no time to stay at
    if (times?.length && isTimeHeld.value && !selectedDateOfSlider.value) {
      isHoldWanted = taskRunId.value !== undefined
      releaseTime()
    }
    if (!times || times.length === 0) {
      // Nor is it lost on a map without times
      if (!doFollowNow.value && !props.independentContext) {
        requestedDate.value ??= selectedDateOfSlider.value
      }
      selectedDateOfSlider.value = undefined
    }
  },
)

// A map with a context of its own is for a report, see NodeScreenshotDialog
if (props.independentContext) {
  useReportMapTime({
    times: () => props.times,
    reportTime: () => props.reportTime,
    selectedDate: selectedDateOfSlider,
    doFollowNow,
  })
}

const selectedLocationIds = computed(() => props.locationIds?.split(',') ?? [])
const warningLevelsStore = useWarningLevelsStore()

const locationKinds = computed(() => getLocationKinds(props.geojson))
const hiddenKinds = useHiddenLocationKinds(locationKinds)
const hiddenKindsHere = computed<string[]>({
  // Without the control there is no way to show a kind again
  get: () =>
    props.settings.locationsLayer.locationSearchEnabled
      ? hiddenKinds.value
      : [],
  // It is of all maps, so one without the control leaves it alone
  set: (kinds) => {
    if (props.settings.locationsLayer.locationSearchEnabled) {
      hiddenKinds.value = kinds
    }
  },
})
// Without the locations there is no icon to explain
const crossedLevels = computed(() =>
  showLocationsLayer.value
    ? (props.thresholdKey?.levels.filter(({ isCrossed }) => isCrossed) ?? [])
    : [],
)
/** Asked from the map bar; the next one from elsewhere takes its place */
const shownByBar = shallowRef<ShowOnMapRequest>()
watch(
  () => props.shownLocation,
  () => (shownByBar.value = undefined),
)

const { doShowAggregated, selectedAggregationLabel, aggregations } =
  useAggregations(selectedDate, () => props.layerCapabilities)

watch([doShowAggregated, selectedAggregationLabel], () => setLayerOptions())

const layerOptions = ref<AnimatedRasterLayerOptions>()
const isLoading = ref(false)

const shownLayerTitle = computed(() =>
  showLayer.value ? props.layerCapabilities?.title : undefined,
)
// The time of the layer on the map; without a layer there is no time to show
const shownLayerTime = computed(() => {
  if (isKeptShown.value) return kept.value?.time
  return showLayer.value && !isPictureHidden.value
    ? (pictureTime.value ?? layerOptions.value?.time)
    : undefined
})

// Nothing to see when the layer already shows the name and has no time
const isPanelTitleVisible = computed(
  () =>
    shownLayerTime.value !== undefined ||
    !isSameName(shownLayerTitle.value, panel?.name.value),
)

const legendLayerStyles = ref<Style[]>()
const userSettings = useUserSettingsStore()
const toolsDocked = ref(false)

const showLayer = ref<boolean>(true)
const layerKind = ref(LayerKind.Static)

/** The streamlines start anew, with all that they need */
const retries = ref(0)
const isProvidedDateBusy = useIsProvidedDateBusy()
const isAnyTimeBusy = computed(
  () => isTimeBusy.value || isProvidedDateBusy.value,
)
/** The visualiser of streamlines reads these only at its start */
const elevationBounds = computed(() => {
  const elevation = props.layerCapabilities?.elevation
  if (!elevation) return 'none'
  return `${elevation.lowerValue ?? ''}:${elevation.upperValue ?? ''}`
})
const {
  drawn: drawnLayer,
  picture,
  pictureTime,
  velocities,
  hasFailed: hasDrawFailed,
  status: pictureStatus,
  opacity: pictureOpacity,
  isHidden: isPictureHidden,
  onDrawn,
  onRequest,
  onFailed,
  showNow: showPictureStatusNow,
} = useMapPicture({
  layerState: () => props.layerState,
  capabilities: () => props.layerCapabilities,
  times: () => props.times,
  expectsLayer: () => props.expectsLayer || props.layerName !== '',
  isLayerShown: showLayer,
  requested: layerOptions,
  isLoading,
  isTimeBusy: isAnyTimeBusy,
  // The streamlines of another task run, or with other levels, are a new layer
  drawnAs: () =>
    layerKind.value === LayerKind.Streamline
      ? `${layerKind.value} ${retries.value} ${layerOptions.value?.taskRunId} ${elevationBounds.value}`
      : `${layerKind.value} ${retries.value}`,
  isForReport: props.independentContext,
})
const hasNoData = computed(
  () => props.layerCapabilities?.completelyMissing || !props.times?.length,
)

// To compare the map with another picture of the same layer
const canCompare = computed(
  () => !props.independentContext && !!props.layerCapabilities,
)
const {
  kept,
  layer: keptLayer,
  capabilities: keptCapabilities,
  status: keptStatus,
  isPaused: isKeptPaused,
  isWanted: isKeptWanted,
  isShown: isKeptShown,
  isOfSameRun: isKeptOfSameRun,
  isOfFormerRun: isKeptOfFormerRun,
  canMapDiffer: canMapDifferFromKept,
  canKeep,
  keep: keepPicture,
  drop: dropKept,
  note: keptNote,
  title: keptTitle,
  onDrawn: onKeptDrawn,
  onRequest: onKeptRequest,
  onMapRequest: onKeptMapRequest,
  onFailed: onKeptFailed,
} = useKeptPicture({
  layerName: () => props.layerName,
  capabilities: () => props.layerCapabilities,
  isDataRequested: () => props.isLayerRequested,
  taskRunId,
  requested: layerOptions,
  // Not one that is dimmed, as it is not what the controls say
  picture: () => (pictureStatus.value ? undefined : picture.value),
  isLayerShown: showLayer,
  isStreamline: () => layerKind.value === LayerKind.Streamline,
  isTimeBusy: isAnyTimeBusy,
  isMapHidden: () => !!panel?.hidden.value,
  elevationUnit,
  fetchRunOfLayer: async () =>
    props.nodeId
      ? fetchRunOfLayer(baseUrl, props.nodeId, props.layerName)
      : undefined,
})
const keptRasterLayer = useTemplateRef('keptRasterLayer')
function onPictureRequest(isSame: boolean) {
  onRequest(isSame)
  onKeptMapRequest()
}
const keepReason = computed(() => {
  if (canKeep.value) return undefined
  if (layerKind.value === LayerKind.Streamline) {
    return t('keptPicture.notMoving')
  }
  return t(isKeptShown.value ? 'keptPicture.bShown' : 'keptPicture.noPicture')
})
function keepFromSheet() {
  keepPicture()
  // The button to flip is on the map
  informationPanel.value?.close()
}

const rasterLayer = useTemplateRef('rasterLayer')
/** Asks once more for what failed */
function onRetry() {
  if (pictureStatus.value?.kind === 'layerFailed') {
    emit('retryLayer')
    return
  }
  if (layerKind.value === LayerKind.Streamline) retries.value++
  else rasterLayer.value?.retry()
  showPictureStatusNow()
}

// The line with the status is below the controls, or below the header with them
const { height: controlsHeight } = useElementSize(
  () =>
    mapHeader.value ??
    (unrefElement(controls.value) as HTMLElement | undefined),
  undefined,
  { box: 'border-box' },
)
const statusTop = computed(() =>
  // The controls have that space around them
  mapHeader.value
    ? `${controlsHeight.value + filterHeight.value + 8}px`
    : `${Math.max(controlsHeight.value, 8)}px`,
)

const extentControl = useTemplateRef('extentControl')
const extentHint = ref<ExtentHint>()

const streamlinesCaption = computed(() => {
  const { title, animatedVectors } = props.layerCapabilities ?? {}
  const isMoving = showLayer.value && layerKind.value === LayerKind.Streamline
  // Nothing moves in a picture
  if (!isMoving || !title || props.independentContext) return undefined
  const kind =
    animatedVectors?.particleType === 'wave-crest'
      ? 'movingCrests'
      : 'movingLines'
  // The heading above it has the name of the layer
  return legendHeading.value?.quantity
    ? t(`wms.${kind}Short`)
    : t(`wms.${kind}`, { layer: title })
})

const localPinia = props.independentContext ? createPinia() : undefined
const parentPinia = getActivePinia()
const colourScalesStore = useColourScalesStore(localPinia)
provideColourScalesStore(colourScalesStore)
if (localPinia) {
  setActivePinia(parentPinia)
  onScopeDispose(() => {
    colourScalesStore.clearScales()
    disposePinia(localPinia)
  })
}
const currentColourScaleIds = ref<string[]>([])
const { currentScale: currentColourScale, currentScales: currentColourScales } =
  useColourScales(currentColourScaleIds, () => colourScalesStore.scales)

const screenshotState = useScreenshotState({
  layerName: () => props.layerName,
  capabilities: () => props.layerCapabilities,
  times: () => props.times,
  isLayerShown: showLayer,
  requested: layerOptions,
  chosen: getChosenLayerOptions,
  drawn: drawnLayer,
  drawnTime: () => (drawnLayer.value ? pictureTime.value : undefined),
  hasDrawFailed,
  isStreamline: () => layerKind.value === LayerKind.Streamline,
  colourScale: currentColourScale,
  areLevelsLoading: () => !!props.thresholdKey?.isLoading,
  ensembles,
})
defineExpose({ getScreenshotState: () => screenshotState.value })

const workflowsStore = useWorkflowsStore()
const workflowsOfRuns = useAvailableWorkflowsStore()

const showLocationsLayer = ref<boolean>(props.settings.locationsLayer.show)
watch(
  () => props.settings.locationsLayer.show,
  (show) => {
    showLocationsLayer.value = show
  },
)

const showLocationsControl = computed(
  () =>
    props.settings.locationsLayer.locationSearchEnabled &&
    !workflowsStore.isDrawingBoundingBox &&
    !workflowsStore.isSelectingCoordinate,
)

// They make room for a control that asks for a place on the map
const showLayerControls = computed(
  () =>
    !workflowsStore.isDrawingBoundingBox &&
    !workflowsStore.isSelectingCoordinate,
)
// Then there is no button to go back to A either
watch(showLayerControls, (isThere) => {
  if (!isThere) isKeptWanted.value = false
})
const isLayerOneButton = computed(
  () => phoneControls.value === 'button' && !!props.layerCapabilities,
)
const isMemberInRow = computed(
  () =>
    phoneControls.value === 'row' &&
    !!props.layerCapabilities &&
    showLayer.value &&
    canSelectEnsemble.value,
)
const layerSummary = computed(() => {
  const selection = ensembleSelection.value
  return getLayerSummary(
    {
      aggregation: doShowAggregated.value
        ? aggregations.value.find(
            ({ id }) => id === selectedAggregationLabel.value,
          )
        : undefined,
      member:
        selection && canSelectEnsemble.value
          ? {
              id: selection.ensembleMemberId,
              ids:
                ensembles.value.find(
                  ({ ensembleId }) => ensembleId === selection.ensembleId,
                )?.ensembleMemberIds ?? [],
            }
          : undefined,
      hasTaskRun: taskRunId.value !== undefined,
    },
    (key, named) => t(key, named ?? {}),
  )
})

const aggregationSelect = useTemplateRef('aggregationSelect')
const ensembleMemberPicker = useTemplateRef('ensembleMemberPicker')
const informationPanel = useTemplateRef('informationPanel')

/** Of the button of the layer, with what it says of the member and the run */
const KEEP_LAYER_PX = 120
/** In the menu of the bar of a dashboard panel */
const layerEntries = computed<PanelMenuEntry[]>(() => [
  {
    id: 'layer',
    name: shownLayerTitle.value ?? t('wms.layerInformation'),
    icon: showLayer.value ? 'mdi-layers' : 'mdi-layers-off',
    action: () => informationPanel.value?.open(),
  },
])

/** With one button these are in its sheet */
function inLayerSheet(selector: string) {
  return { focus: () => informationPanel.value?.openAt(selector) }
}

useSpatialDisplayShortcuts({
  aggregation: computed(() => {
    if (!isLayerOneButton.value) return aggregationSelect.value
    const isShown =
      showLayer.value && doShowAggregated.value && aggregations.value.length > 0
    return isShown
      ? inLayerSheet(
          '[data-layer-setting="period"] [aria-checked="true"][role="radio"]',
        )
      : null
  }),
  ensemble: computed(() => {
    if (!isLayerOneButton.value) return ensembleMemberPicker.value
    return showLayer.value && canSelectEnsemble.value
      ? inLayerSheet(
          '[data-layer-setting="member"] .member-input :is(input, button)',
        )
      : null
  }),
  layerSelects: useTemplateRef<HTMLElement>('layerSelects'),
})

const { baseMap, mapStyle } = useBaseMap()

const { overlays, hasOverlays, visibleOverlays } = useOverlays(
  () => props.settings.overlays,
)

provideLayerOrder(overlays, baseMap)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const maxValuesStartTime = ref<Date | null>(null)
const maxValuesEndTime = ref<Date | null>(null)
const maxValuesTaskRunId = ref<string>()
const maxTimeSeriesFilter = computed(() => {
  if (
    !props.layerName ||
    !maxValuesStartTime.value ||
    !maxValuesEndTime.value
  ) {
    return undefined
  }

  const filter: TimeSeriesGridMaxValuesFilter = {
    layers: props.layerName,
    startTime: maxValuesStartTime.value.toISOString(),
    endTime: maxValuesEndTime.value.toISOString(),
    taskRunId: maxValuesTaskRunId.value,
    aggregation: doShowAggregated.value
      ? (selectedAggregationLabel.value ?? undefined)
      : undefined,
    useDisplayUnits: userSettings.useDisplayUnits,
    convertDatum: userSettings.convertDatum,
    // NOTE: this endpoint does not yet accept ensemble parameters, so it may
    //       return values that do not match the currently selected ensemble.
  }
  return filter
})
const { timeSeries: maxValuesTimeSeries } = useWmsMaxValuesTimeSeries(
  baseUrl,
  maxTimeSeriesFilter,
)

// Set the start and end time for the workflow based on the WMS layer capabilities.
watchEffect(() => {
  if (props.independentContext) return
  workflowsStore.startTime = props.layerCapabilities?.firstValueTime ?? ''
  workflowsStore.endTime = props.layerCapabilities?.lastValueTime ?? ''
})

watch(
  legendLayerStyles,
  (styles) => {
    if (styles === undefined) {
      currentColourScaleIds.value = []
      return
    }

    const nextScaleIds = styles.map((style) =>
      getScaleId(legendLayerName(), style),
    )
    const hasStyleChanges =
      nextScaleIds.length !== currentColourScaleIds.value.length ||
      nextScaleIds.some(
        (id, index) => id !== currentColourScaleIds.value[index],
      )
    if (!hasStyleChanges) {
      return
    }
    currentColourScaleIds.value = nextScaleIds
    addScalesForStyles(styles)
  },
  { immediate: true },
)

// The legend of the range that the map is drawn with. Asked again when the
// capabilities are renewed
watch(
  [
    () => currentColourScale.value?.id,
    () => currentColourScale.value?.requestRange,
    () => props.layerCapabilities?.styles,
  ],
  ([id, , styles], [formerId, , formerStyles]) => {
    if (!id) return
    const again = id === formerId && styles !== formerStyles
    void colourScalesStore.loadLegend(id, { again })
  },
  { immediate: true },
)

watch(
  () => userSettings.useDisplayUnits,
  () => {
    // The store drops the scales of the former units
    addScalesForStyles(legendLayerStyles.value ?? [])
  },
)

// The capabilities of the last layer stay until those of the next one are here
function legendLayerName(): string {
  return props.layerCapabilities?.name ?? props.layerName
}

function addScalesForStyles(styles: Style[]): void {
  const layerName = legendLayerName()
  styles.forEach((style) => {
    colourScalesStore.addScale(style, layerName, userSettings.useDisplayUnits)
  })
}

const selectedCoordinate = computed(() => {
  if (props.latitude === undefined || props.longitude === undefined) return

  return new LngLat(+props.longitude, +props.latitude)
})

const hasLocations = computed(() => {
  return props.locations?.length
})

function onLocationClick(event: MapLayerMouseEvent | MapLayerTouchEvent): void {
  if (!event.features) return
  const locationId: string | undefined =
    event.features[0].properties?.locationId
  if (!locationId) return
  const { ctrlKey, metaKey } = event.originalEvent
  openLocation(locationId, ctrlKey || metaKey)
}

function openLocation(locationId: string, isAdded = false): void {
  if (!props.settings.locationsLayer.singleClickAction) return
  const appendLocationId = (id: string) => {
    const locationIds = props.locationIds?.split(',') ?? []
    return Array.from(new Set([...locationIds, id]))
  }

  const newLocationIds = isAdded ? appendLocationId(locationId) : [locationId]

  const locationIds = Array.from(
    new Set(
      newLocationIds.flatMap((id) =>
        getLocationWithChilds(id, locationToChildrenMap.value),
      ),
    ),
  )
  onLocationsChange(locationIds)
}

const locationsLayer = useTemplateRef('locationsLayer')
const drawnLocationIds = shallowRef<ReadonlySet<string>>()
function onLocationsDrawn(locationIds: ReadonlySet<string> | undefined): void {
  drawnLocationIds.value = locationIds
  emit('locationsDrawn', locationIds)
}

/** The location that was asked for in the list of locations */
const askedLocation = shallowRef<AskedLocation>()
function onLocationAsked(asked: AskedLocation | undefined): void {
  askedLocation.value = asked
  if (asked) {
    shownByBar.value = { locationId: asked.locationId, withCard: true }
  }
}

function onLocationsChange(locationIds: string[]): void {
  emit('changeLocationIds', locationIds)
}

function onLayerChange(newLayerName: string): void {
  emit('changeLayer', newLayerName)
}

const canUseStreamlines = computed(
  () => props.layerCapabilities?.animatedVectors !== undefined,
)

// When the layer changes, select a default layer type (static or animated).
watch(
  () => props.layerCapabilities,
  () => (layerKind.value = getDefaultLayerKind()),
  { immediate: true },
)
function getDefaultLayerKind() {
  // If we cannot use streamlines, always use static.
  if (!canUseStreamlines.value) {
    return LayerKind.Static
  }
  if (userSettings.preferredLayerKind !== null) {
    // If we have a preference, use that.
    return userSettings.preferredLayerKind
  }
  // Otherwise, use streamlines.
  return LayerKind.Streamline
}

const currentTime = useCurrentTime()

// FEWS mostly sends the last time as its default. The map then opens at the
// time nearest to now, which for a forecast is not its end.
const specifiedTime = computed(() => {
  const time = props.timesDefault
  return time?.getTime() === props.times?.at(-1)?.getTime() ? undefined : time
})

const runStart = computed(() => getRunStart(props.layerCapabilities))

/** The run that the capabilities are of, which follow the choice of a run */
const runOfData = ref(taskRunId.value)
watch(
  () => props.layerCapabilities,
  () => (runOfData.value = taskRunId.value),
)
/**
 * The capabilities that go with the picture on the map: those of the next run
 * are here before its picture is
 */
const dataOfPicture = computed<{ taskRunId?: string; data?: Layer }>(
  (former) => {
    const onMap = picture.value
    if (!onMap || onMap.taskRunId === runOfData.value) {
      return { taskRunId: runOfData.value, data: props.layerCapabilities }
    }
    return former && former.taskRunId === onMap.taskRunId
      ? former
      : { taskRunId: onMap.taskRunId }
  },
)

const shownPicture = computed<ShownPicture | undefined>(() => {
  if (!showLayer.value || !props.layerName) return undefined
  const keptPictureB = isKeptShown.value ? kept.value : undefined
  if (keptPictureB) {
    return {
      taskRunId: keptPictureB.taskRunId,
      time: keptPictureB.time,
      data: keptCapabilities.value,
      // The settings that both pictures have are those of the map
      sum: layerOptions.value?.aggregationLabel,
      formerRun:
        !keptPictureB.taskRunId && isKeptOfFormerRun.value
          ? { timeZero: keptPictureB.run?.timeZero }
          : undefined,
    }
  }
  const onMap = picture.value
  const chosen = onMap ?? layerOptions.value
  return {
    taskRunId: chosen ? chosen.taskRunId : taskRunId.value,
    time: onMap ? pictureTime.value : undefined,
    data: dataOfPicture.value.data,
    sum: chosen?.aggregationLabel,
  }
})

const {
  notice: runNotice,
  output: runOutput,
  nonCurrentIds: nonCurrentRunIds,
  isOfOtherRun,
} = useRunNotice({
  nodeId: () => props.nodeId,
  layerName: () => props.layerName,
  shown: shownPicture,
  otherTaskRunIds: () => [taskRunId.value, kept.value?.taskRunId],
})

const textContext = computed(() => ({
  now: currentTime.value,
  locale: locale.value,
  t: (key: string, named?: Record<string, unknown>) => t(key, named ?? {}),
}))
// Beside the time of A
const sidePrefix = computed(() =>
  isKeptShown.value && !isKeptOfSameRun.value ? 'B: ' : '',
)

const dataInfo = computed<(string | DataText)[]>(() => {
  if (!showLayer.value) return []
  const notice = runNotice.value
  const prefix = sidePrefix.value
  // The current run is said as ever
  if (
    notice &&
    (notice.kind || notice.outside || notice.isCurrent === undefined)
  ) {
    return getRunLine(notice, textContext.value).map((line) =>
      prefix ? { ...line, prefix } : line,
    )
  }
  const data = prefix ? keptCapabilities.value : dataOfPicture.value.data
  const info = getDataInfo(data, currentTime.value, locale.value, t)
  if (isOfOtherRun.value) {
    // Said when there is room for it
    const note = t('runNotice.layerNotOfRun')
    info.unshift(...(info[0] ? [`${info[0]} · ${note}`] : []), note)
  }
  return info.map((text) => `${prefix}${text}`)
})

const missingRunPlate = computed(() => {
  const { missingRun: missing } = props
  if (!missing || !showLayer.value || isKeptShown.value) return undefined
  // A layer without a run, such as observed rain, shows no current run either
  if (props.layerState === 'loading' || !runStart.value) return undefined
  const workflow = workflowsOfRuns.byId(missing.run?.workflowId ?? '')?.name
  return getMissingRunPlate(missing, workflow, textContext.value)
})
/** In place of the name of the run, which the map does not show */
const missingRunText = computed(() => {
  const reason = props.missingRun?.reason
  return reason && t(`runNotice.missingShort.${reason}`)
})
const runPlate = computed(
  () =>
    (showLayer.value && runNotice.value
      ? getRunPlate(runNotice.value, textContext.value)
      : undefined) ?? missingRunPlate.value,
)

// Where the plate would cover the legend, it is left out, and the select of
// the run in the toolbar warns instead
const legendRoom = shallowRef<LegendRoom>()
const isPlateIn = ref(true)
/**
 * The select can warn of the picture when the run that it names is that of the
 * picture: not of B, nor while the picture of another run is still on the map.
 * A phone does not always show the select.
 */
const hasRunSelect = computed(
  () =>
    showLayerControls.value &&
    !phoneControls.value &&
    !isKeptShown.value &&
    taskRunId.value !== undefined &&
    shownPicture.value?.taskRunId === taskRunId.value,
)
const runSelectWarning = computed(() => {
  if (!runPlate.value || isPlateIn.value || !hasRunSelect.value) {
    return undefined
  }
  const { kind, name } = runNotice.value ?? {}
  return kind === 'whatIf'
    ? (name ?? t('runNotice.whatIf'))
    : t('runNotice.notCurrent')
})

/** Picked in the select, it is the way back, like the button on the plate */
function onPickCurrentRun(): void {
  // After picking it has held the time, as picking any run does
  void nextTick(releaseTime)
}

// A slider without room for it, as on a phone, leaves the age to the legend
const isDataInfoOmitted = ref(false)
const isAgeLeftToLegend = computed(
  () => !!showDateTimeSlider.value && isDataInfoOmitted.value,
)
const legendRun = computed(() => {
  const missing = missingRunPlate.value
  if (missing) return { flag: missing.shortFlag, text: missing.t0 }
  if (!showLayer.value || !runNotice.value) return undefined
  const line = getLegendRun(
    runNotice.value,
    textContext.value,
    isAgeLeftToLegend.value,
  )
  return line && { ...line, prefix: sidePrefix.value }
})
// The icons are of the current run, whatever the picture is of
const legendRunNote = computed(() =>
  legendRun.value &&
  shownPicture.value?.taskRunId !== undefined &&
  crossedLevels.value.length > 0
    ? t('runNotice.iconsNotFollowing')
    : '',
)
const legendAge = computed(() => {
  // The line of the run has it
  if (!isAgeLeftToLegend.value || legendRun.value) return ''
  const line = runNotice.value?.outside
    ? dataInfo.value[0]
    : dataInfo.value.at(-1)
  if (typeof line !== 'object') return line ?? ''
  return `${line.prefix ?? ''}${line.flag ?? ''}${line.text}`
})

/** Back to the current run, and to now when the run had stopped that */
function showCurrentRun(): void {
  if (taskRunId.value === undefined) return
  toggleTaskRun()
  releaseTime()
}

// What the legend says is of the picture, which follows the slider with a delay
const shownDate = computed(() =>
  isKeptShown.value
    ? kept.value?.time
    : (pictureTime.value ?? selectedDate.value),
)

const legendHeading = computed(() => {
  const label = doShowAggregated.value ? selectedAggregationLabel.value : null
  const item = aggregations.value.find(({ id }) => id === label)
  const scale = currentColourScale.value
  if (!props.layerCapabilities || !(scale || legendPending.value)) {
    return undefined
  }
  // Without the start of a run, FEWS says nothing about where a sum starts.
  // Not item.startDate: that follows the slider, ahead of the picture
  const run = isKeptShown.value
    ? getRunStart(keptCapabilities.value)
    : runStart.value
  const shown = shownDate.value
  const start = run && shown && run < shown ? run : undefined
  return getLegendHeading(
    {
      quantity: props.layerCapabilities.title,
      unit: scale?.unit,
      aggregation: item && {
        type: item.type,
        label: item.label,
        startDate:
          start &&
          formatShortTime(
            start,
            currentTime.value,
            locale.value,
            // A report is read on another day
            props.independentContext || !isSameDisplayDay(start, shown!),
          ),
      },
    },
    t,
  )
})
const legendSwatches = computed(() => {
  const scale = currentColourScale.value
  return scale
    ? getOutsideSwatches(scale.colourMap, scale.outsideColours, t)
    : []
})
function isSameDisplayDay(first: Date, second: Date): boolean {
  return toDisplayDateTime(first).hasSame(toDisplayDateTime(second), 'day')
}

// Colours of another range than the picture has would mislead
const legendPending = computed(() => {
  const scale = currentColourScale.value
  if (!scale) {
    // Nothing to try again in a picture
    return props.independentContext
      ? undefined
      : colourScalesStore.missingScales[currentColourScaleIds.value[0]]
  }
  if (scale.legendRange === scale.requestRange) return undefined
  return scale.hasLegendFailed ? 'failed' : 'loading'
})

function retryLegend(): void {
  const id = currentColourScale.value?.id
  if (id) void colourScalesStore.loadLegend(id, { again: true })
  else addScalesForStyles(legendLayerStyles.value ?? [])
}

// The highest values of the layer are of all members and of no elevation
const legendNote = computed(() => {
  if (!showLayer.value || canSelectEnsemble.value || layerHasElevation.value) {
    return ''
  }
  // Outside the run it is not certain what the picture is of, if any
  if (runNotice.value?.outside) return ''
  // They are of the data that the map has now
  if (
    isKeptShown.value &&
    (!isKeptOfSameRun.value || canMapDifferFromKept.value)
  ) {
    return ''
  }
  const time = shownDate.value?.getTime()
  const value = maxValuesTimeSeries.value.find(
    ({ x }) => x.getTime() === time,
  )?.y
  // A list of classes names its highest one as open: ">= 100"
  const scale = currentColourScale.value
  const top = scale?.useGradients
    ? getExceededTop(scale.colourMap, value)
    : undefined
  return top === undefined ? '' : t('wms.valuesAbove', { value: top })
})

const hasTimeSlider = computed(
  () => !!showDateTimeSlider.value && !!props.times?.length,
)
/** In a low window the slider starts after the legend, when both fit */
const sliderStart = ref<number>()
// Clear of the date time slider, whose buttons are --ui-control-height high
// (32px compact, 40px comfortable, 44px touch), with marks above its track
const offsetBottomControls = computed(() => {
  if (!hasTimeSlider.value) return '0px'
  return showTimeSnapshotFrames.value
    ? 'calc(116px + var(--ui-control-height))'
    : 'calc(46px + var(--ui-control-height))'
})

const elevationSliderBottom = computed(() => {
  return showTimeSnapshotFrames.value
    ? 'calc(171px + var(--ui-control-height))'
    : 'calc(101px + var(--ui-control-height))'
})

const layerHasElevation = computed(() => {
  return props.layerCapabilities?.elevation !== undefined
})

// The elevation slider keeps clear of all else on the map
const elevationSlider = useTemplateRef('elevationSlider')
const elevationBase = useTemplateRef('elevationBase')
const getSliderElement = () =>
  elevationSlider.value?.$el as HTMLElement | undefined
const {
  placement: sliderPlacement,
  reach: sliderReach,
  style: sliderStyle,
} = useSliderPlacement(getSliderElement, () => elevationBase.value)
const legendSlider = computed(() =>
  layerHasElevation.value
    ? {
        element: getSliderElement(),
        right: sliderPlacement.value?.right,
        reach: sliderReach.value,
      }
    : undefined,
)
const elevationStyle = computed(
  () => sliderStyle.value ?? { bottom: elevationSliderBottom.value },
)

watch(
  () => props.layerCapabilities,
  (layer) => {
    legendLayerStyles.value = props.layerCapabilities?.styles
    if (
      props.layerCapabilities &&
      legendLayerStyles.value === undefined &&
      props.layerName
    ) {
      legendLayerStyles.value = [
        {
          title: props.layerName,
        },
      ]
    }

    if (layer?.elevation) {
      const max = layer.elevation.upperValue ?? 0
      const min = layer.elevation.lowerValue ?? 0
      if (currentElevation.value > max) currentElevation.value = max
      if (currentElevation.value < min) currentElevation.value = min
      minElevation.value = min
      maxElevation.value = max
      elevationUnit.value =
        (layer.elevation as ElevationWithUnitSymbol).unitSymbol ?? ''
      elevationTicks.value = layer.elevation.irregularTicks
    }

    maxValuesStartTime.value = props.times?.[0] ?? null
    maxValuesEndTime.value = props.times?.at(-1) ?? null
    maxValuesTaskRunId.value = taskRunId.value

    goToNearest(props.times)
    setLayerOptions()
  },
  { immediate: true, deep: true },
)

watch(currentElevation, () => {
  debouncedSetLayerOptions()
})

watch(
  () => layerOptions.value?.elevation,
  (elevation) => {
    // Follow the debounced layerOption's elevation value.
    emit('update:elevation', elevation)
  },
  { immediate: true },
)

watch(
  () => layerOptions.value?.ensembleSelection,
  (ensembleSelection) => {
    // Follow the ensemble selection of the layer, so the time series of a
    // clicked location show the same ensemble member as the map.
    emit('update:ensembleSelection', ensembleSelection)
  },
  { immediate: true },
)

watch(
  [() => currentColourScale.value?.range, () => userSettings.useDisplayUnits],
  () => {
    setLayerOptions()
  },
  { deep: true },
)

watch(selectedDate, (date) => {
  // Already asked for, together with the capabilities of the layer
  if (date?.getTime() === layerOptions.value?.time?.getTime()) return
  debouncedSetLayerOptions()
})

function setLayerOptions(): void {
  layerOptions.value = getChosenLayerOptions()
}

function getChosenLayerOptions(): AnimatedRasterLayerOptions | undefined {
  if (!props.layerName || !selectedDate.value || !props.layerCapabilities) {
    return undefined
  }

  return {
    name: props.layerName,
    time: selectedDate.value,
    aggregationLabel: doShowAggregated.value
      ? (selectedAggregationLabel.value ?? undefined)
      : undefined,
    bbox: props.layerCapabilities.boundingBox
      ? convertBoundingBoxToLngLatBounds(props.layerCapabilities.boundingBox)
      : undefined,
    elevation: clamp(
      currentElevation.value,
      minElevation.value,
      maxElevation.value,
    ),
    colorScaleRange: currentColourScale.value?.requestRange,
    style: currentColourScale.value?.style,
    useDisplayUnits: userSettings.useDisplayUnits,
    useLastValue: isInDatesRange(selectedDate.value, props.times),
    taskRunId: taskRunId.value,
    ensembleSelection: ensembleSelection.value ?? undefined,
  }
}

const { capabilities: staticCapabilities } = useWmsCapabilities(baseUrl, {
  // @ts-expect-error Missing in json-schema definition
  layerType: 'static',
})

const nodeBox = computed(() => toBox(props.boundingBox))
const layerBox = computed(() => toBox(props.layerCapabilities?.boundingBox))
// Where the map opens; the control for the extent moves it from there
const startBox = nodeBox.value

function toBox(boundingBox: BoundingBox | undefined) {
  return boundingBox
    ? toValidBox(convertBoundingBoxToLngLatBounds(boundingBox))
    : undefined
}

function onCoordinateClick(
  event: MapLayerMouseEvent | MapLayerTouchEvent,
): void {
  if (workflowsStore.isSelectingCoordinate) {
    workflowsStore.coordinate = event.lngLat
    return
  }

  emit(
    'coordinateClick',
    +roundCoordinateToString(event.lngLat.lat),
    +roundCoordinateToString(event.lngLat.lng),
  )
}

const isLayerReadable = computed(
  () =>
    // The same conditions as for the chart of a point
    props.settings.wmsLayer.doubleClickAction &&
    (props.layerCapabilities?.onlyGrids ?? true) &&
    !!props.layerCapabilities?.boundingBox,
)
/** The chosen picture, once it is on the map or has failed */
const settledPicture = computed(() => {
  const chosen = getChosenLayerOptions()
  const onMap =
    picture.value ?? (hasDrawFailed.value ? layerOptions.value : undefined)
  return isEqual(chosen, onMap) ? chosen : undefined
})
/** Not at each renewal of the capabilities, only when they tell of new data */
const dataVersion = computed(() => {
  const { firstValueTime, lastValueTime, completelyMissing } =
    props.layerCapabilities ?? {}
  return [firstValueTime, lastValueTime, completelyMissing].join()
})
const {
  point,
  formerPoint,
  state: pointState,
  text: pointText,
  isPending: isPointPending,
  mark: pointMark,
  canRead: canReadPoint,
  pick: pickPoint,
  retry: retryPoint,
} = usePointReadout({
  nodeId: () => props.nodeId,
  layerState: () => props.layerState,
  isLayerShown: showLayer,
  isReadable: isLayerReadable,
  hasNoData,
  layerBox,
  picture: settledPicture,
  info: () => ({
    times: props.times ?? [],
    aggregationType: aggregations.value[0]?.type,
    runStart: runStart.value,
    dataVersion: dataVersion.value,
    hasElevation: layerHasElevation.value,
  }),
  isBusy: () => isAnyTimeBusy.value || !!panel?.hidden.value,
  member: () =>
    canSelectEnsemble.value
      ? ensembleSelection.value?.ensembleMemberId
      : undefined,
  scaleUnit: () => currentColourScale.value?.unit,
  streamlines: () =>
    layerKind.value === LayerKind.Streamline
      ? {
          velocities: velocities.value,
          shown: picture.value,
          chosen: getChosenLayerOptions(),
          isBusy: isAnyTimeBusy.value,
          isLoading: isLoading.value,
          hasFailed: hasDrawFailed.value,
          isWaveCrest:
            props.layerCapabilities?.animatedVectors?.particleType ===
            'wave-crest',
          isOtherScale: hasOtherLabelScale(
            currentColourScale.value?.colourMap ?? [],
          ),
        }
      : undefined,
  isOtherShown: isKeptShown,
})
const pointSubject = computed(() =>
  [props.layerName, point.value?.lng, point.value?.lat].join(),
)
const mapTools = useTemplateRef('mapTools')

function openPointChart(): void {
  if (point.value) onCoordinateMoved(point.value.lat, point.value.lng)
}
/** The chart has a mark of its own on the map */
const isPointInChart = computed(() => {
  const { lat, lng } = point.value ?? {}
  if (lat === undefined || lng === undefined) return false
  return (
    +roundCoordinateToString(lat) === Number(props.latitude ?? Number.NaN) &&
    +roundCoordinateToString(lng) === Number(props.longitude ?? Number.NaN)
  )
})

function onCoordinateMoved(lat: number, lng: number): void {
  emit(
    'coordinateClick',
    +roundCoordinateToString(lat),
    +roundCoordinateToString(lng),
  )
}
</script>

<style scoped>
.spatial-display {
  position: relative;
}

.spatial-display__slider-base {
  position: absolute;
  width: 0;
  height: 0;
  visibility: hidden;
}

.spatial-display__slider {
  /* Browsers round the corners of the window, and phone screens even more.
     The bottom corners follow that radius, so the gap stays the same width. */
  --window-corner-radius: 20px;
  --slider-inset: 5px;
  --datetime-slider-corner-radius: calc(
    var(--window-corner-radius) - var(--slider-inset)
  );
  position: absolute;
  bottom: var(--slider-inset);
  left: var(--slider-inset);
  right: var(--slider-inset);
  z-index: 1000;
  backdrop-filter: blur(5px);
  background-color: color-mix(in srgb, var(--ui-surface) 80%, transparent);
  box-shadow: 0 0 5px rgba(0, 0, 0, 0.5);
}

/* Phones, in portrait and landscape. The slider spans the bottom of the
   screen, with its content inset to clear the rounded screen corners. */
@media (pointer: coarse) and (max-width: 600px),
  (pointer: coarse) and (max-height: 600px) {
  .spatial-display__slider {
    --slider-inset: 0px;
    --datetime-slider-corner-radius: 0px;
    --datetime-slider-safe-corner-radius: 55px;
  }
}

/* Every row of the map counts. The start and the end of the slider still clear
   the corners of the screen, and its buttons are further from them. */
.spatial-display__slider.spatial-display__slider--low {
  --datetime-slider-bottom-padding: max(6px, env(safe-area-inset-bottom, 0px));
}

/* The custom controls wrap before the column of MapLibre controls on the
   right (10px from the edge, --ui-control-height wide), so they never overlap
   it, also on a phone. */
.mapcomponent__controls-container {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  position: absolute;
  max-width: calc(100% - var(--ui-control-height) - 12px);
  z-index: 3;
}

/* The bar has a width of its own there, for what has to be shortened */
.mapcomponent__controls-container--phone {
  width: 100%;
  padding-top: max(8px, env(safe-area-inset-top));
  padding-inline-start: max(8px, env(safe-area-inset-left));
  pointer-events: none;
}

.mapcomponent__controls-container--phone > :deep(:not(.map-controls-bar)) {
  pointer-events: auto;
}

/* What the filters of the locations hide, over the map */
.spatial-display__panel-filter {
  position: absolute;
  z-index: 3;
  max-width: calc(100% - var(--ui-control-height) - 12px);
  padding: 8px 8px 0;
}

.spatial-display__panel-filter:empty {
  display: none;
}

/* A long name of the panel is shortened; a fieldset does not shrink by itself */
.mapcomponent__controls-container :deep(.mapcomponent__panel-title) {
  min-width: 0;
}
</style>

<style>
.maplibregl-ctrl-bottom-right,
.maplibregl-ctrl-bottom-left {
  bottom: v-bind('offsetBottomControls') !important;
}
</style>
