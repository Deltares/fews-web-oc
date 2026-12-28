import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { ref, shallowRef } from 'vue'
import type { Ensemble, Layer } from '@deltares/fews-wms-requests'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { useScreenshotState } from '@/services/useScreenshotState'
import type { ColourScale } from '@/stores/colourScales'

vi.mock('@/stores/taskRuns', () => ({
  useTaskRunsStore: () => ({
    getTaskRunById: (id: string) =>
      id === 'run-1'
        ? { workflowId: 'morning', timeZeroTimestamp: 1000 }
        : undefined,
  }),
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({ byId: () => ({ name: 'Morning run' }) }),
}))

const at = (time: string) => new Date(`2026-12-25T${time}:00.000Z`)
const currents = {
  name: 'currents',
  title: 'Tidal currents',
  elevation: { unitSymbol: 'm', lowerValue: -20, upperValue: 0 },
} as Layer
const waves = { name: 'waves', title: 'Wave height' } as Layer

describe('useScreenshotState', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function setup(more: Partial<AnimatedRasterLayerOptions> = {}) {
    const layer = {
      name: 'currents',
      time: at('03:30'),
      elevation: -5,
      ...more,
    }
    const options = {
      layerName: ref('currents'),
      capabilities: shallowRef<Layer | undefined>(currents),
      times: shallowRef<Date[] | undefined>([at('03:30'), at('04:00')]),
      isLayerShown: ref(true),
      requested: shallowRef<AnimatedRasterLayerOptions | undefined>(layer),
      chosen: shallowRef<AnimatedRasterLayerOptions | undefined>({ ...layer }),
      drawn: shallowRef<AnimatedRasterLayerOptions | undefined>({ ...layer }),
      hasDrawFailed: ref(false),
      isStreamline: ref(false),
      colourScale: ref<ColourScale>(),
      areLevelsLoading: ref(false),
      ensembles: shallowRef<Ensemble[]>([]),
    }
    return { ...options, state: useScreenshotState(options) }
  }

  it('describes the layer that the map draws', () => {
    const { state } = setup()
    expect(state.value.blocker).toBeUndefined()
    expect(state.value.context).toMatchObject({
      source: 'currents',
      layerTitle: 'Tidal currents',
      elevation: { value: -5, unit: 'm', isDepth: false },
      validTime: '2026-12-25T03:30:00.000Z',
    })
  })

  it('has the time that is drawn, which can be the nearest one', () => {
    const options = setup()
    const drawnTime = ref<Date>()
    const state = useScreenshotState({ ...options, drawnTime })
    expect(state.value.context?.validTime).toBe('2026-12-25T03:30:00.000Z')
    drawnTime.value = at('03:00')
    expect(state.value.context?.validTime).toBe('2026-12-25T03:00:00.000Z')
  })

  it('has no context while the capabilities are of another layer', () => {
    const { state, layerName, capabilities, requested, chosen, drawn } = setup()
    layerName.value = 'waves'
    const layer = { name: 'waves', time: at('03:30') }
    requested.value = chosen.value = drawn.value = layer
    expect(state.value).toEqual({ blocker: 'loading' })

    capabilities.value = waves
    expect(state.value.blocker).toBeUndefined()
    expect(state.value.context?.layerTitle).toBe('Wave height')
    expect(state.value.context?.elevation).toBeUndefined()
  })

  it.each([
    { time: at('04:00') },
    { elevation: -10 },
    { colorScaleRange: '0,5' },
  ])('waits until the map draws %o', (change) => {
    const { state, requested, chosen, drawn } = setup()
    const layer = { ...chosen.value!, ...change }
    chosen.value = layer
    expect(state.value.blocker).toBe('loading')
    requested.value = { ...layer }
    expect(state.value.blocker).toBe('loading')
    drawn.value = undefined
    expect(state.value.blocker).toBe('loading')
    drawn.value = { ...layer }
    expect(state.value.blocker).toBeUndefined()
  })

  it('waits for the legend of the chosen range', () => {
    const { state, colourScale } = setup()
    colourScale.value = { requestRange: '0,5' } as ColourScale
    expect(state.value.blocker).toBe('loading')
    colourScale.value.hasLegendFailed = true
    expect(state.value.blocker).toBe('legendFailed')
    colourScale.value.legendRange = '0,5'
    expect(state.value.blocker).toBeUndefined()
  })

  it('waits for the names of the threshold levels', () => {
    const { state, areLevelsLoading } = setup()
    areLevelsLoading.value = true
    expect(state.value.blocker).toBe('loading')
    areLevelsLoading.value = false
    expect(state.value.blocker).toBeUndefined()
  })

  it('says that the request failed until the user chooses another', () => {
    const { state, chosen, drawn, hasDrawFailed } = setup()
    drawn.value = undefined
    hasDrawFailed.value = true
    expect(state.value.blocker).toBe('failed')
    chosen.value = { ...chosen.value!, time: at('04:00') }
    expect(state.value.blocker).toBe('loading')
  })

  it('says that the layer has no times or is hidden', () => {
    const { state, times, isLayerShown } = setup()
    isLayerShown.value = false
    expect(state.value).toEqual({ blocker: 'hidden' })
    times.value = []
    expect(state.value).toEqual({ blocker: 'noTimes' })
  })

  it('names the aggregation, member and task run that are not the default', () => {
    const { state, capabilities, ensembles, isStreamline } = setup({
      aggregationLabel: '3 hours',
      ensembleSelection: { ensembleId: 'global', ensembleMemberId: '2' },
      taskRunId: 'run-1',
    })
    capabilities.value = {
      ...currents,
      aggregation: [{ labels: ['1 hour', '3 hours'] }],
    } as Layer
    ensembles.value = [{ ensembleId: 'global', ensembleMemberIds: ['1', '2'] }]
    expect(state.value.context).toMatchObject({
      aggregation: '3 hours',
      ensembleMember: '2',
      taskRun: { name: 'Morning run', timeZero: 1000 },
    })

    // Streamlines are drawn without them
    isStreamline.value = true
    expect(state.value.context?.aggregation).toBeUndefined()
    expect(state.value.context?.taskRun).toBeUndefined()
    expect(state.value.context?.ensembleMember).toBe('2')
  })

  it('does not name the defaults, but says when the aggregation is off', () => {
    const { state, capabilities, requested, ensembles } = setup({
      aggregationLabel: '1 hour',
      ensembleSelection: { ensembleId: 'global', ensembleMemberId: '1' },
    })
    capabilities.value = {
      ...currents,
      aggregation: [{ labels: ['1 hour', '3 hours'] }],
    } as Layer
    ensembles.value = [{ ensembleId: 'global', ensembleMemberIds: ['1', '2'] }]
    expect(state.value.context?.aggregation).toBeUndefined()
    expect(state.value.context?.ensembleMember).toBeUndefined()
    requested.value = { ...requested.value!, aggregationLabel: undefined }
    expect(state.value.context?.aggregation).toBeNull()
  })
})
