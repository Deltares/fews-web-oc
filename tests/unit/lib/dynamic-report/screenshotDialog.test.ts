// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  collectMapNodes,
  findNearestMapNodeInBranch,
  formatReportTimeStatus,
  formatScreenshotCaption,
  formatScreenshotNodeLabel,
  resolveInitialScreenshotNodeId,
  type ScreenshotContext,
} from '@/lib/dynamic-report/screenshotDialog'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'

const mapNode = (id: string, name: string): TopologyNode => ({
  id,
  name,
  gridDisplaySelection: { plotId: `${id}-plot` },
})

const reportNode = (id: string, name: string): TopologyNode => ({
  id,
  name,
  dynamicReportDisplay: { id: `${id}-report` },
})

const folderNode = (
  id: string,
  name: string,
  children: TopologyNode[],
): TopologyNode => ({
  id,
  name,
  topologyNodes: children,
})

const translate = (key: string, params?: Record<string, unknown>) =>
  i18n.global.t(key, params ?? {})

describe('screenshotDialog helpers', () => {
  beforeEach(async () => {
    vi.stubEnv('TZ', 'UTC')
    setDisplayTimeZone('UTC')
    await setI18nLanguage(i18n, 'en-GB')
  })

  afterEach(() => {
    setDisplayTimeZone(SYSTEM_TIME_ZONE)
    vi.unstubAllEnvs()
  })

  describe('collectMapNodes and formatScreenshotNodeLabel', () => {
    it('includes parent names so equal node names can be told apart and marks the dashboard map', () => {
      const roots: TopologyNode[] = [
        mapNode('weather-wind', 'Wind'),
        folderNode('north', 'North Basin', [
          mapNode('north-level', 'Water level'),
          reportNode('north-report', 'Forecast report'),
        ]),
        folderNode('south', 'South Basin', [
          mapNode('south-level', 'Water level'),
        ]),
      ]

      const entries = collectMapNodes(roots)
      expect(entries.map((entry) => entry.node.id)).toEqual([
        'weather-wind',
        'north-level',
        'south-level',
      ])

      const labels = entries.map((entry) =>
        formatScreenshotNodeLabel(entry, {
          dashboardMapNodeIds: ['north-level', 'south-level'],
          mapOfDashboardLabel: 'map of this dashboard',
        }),
      )
      expect(labels).toEqual([
        'Wind',
        'Water level · North Basin · map of this dashboard',
        'Water level · South Basin · map of this dashboard',
      ])
    })
  })

  describe('findNearestMapNodeInBranch and resolveInitialScreenshotNodeId', () => {
    const topology: TopologyNode[] = [
      folderNode('atmosphere', 'Atmosphere', [
        mapNode('air-pressure', 'Air pressure'),
      ]),
      folderNode('marine', 'Marine', [
        folderNode('estuary', 'Estuary', [
          reportNode('estuary-report', 'Estuary report'),
          mapNode('estuary-currents', 'Tidal currents'),
        ]),
        folderNode('offshore', 'Offshore', [
          folderNode('offshore-reports', 'Reports', [
            reportNode('offshore-report', 'Offshore report'),
          ]),
          folderNode('offshore-maps', 'Maps', [
            mapNode('offshore-waves', 'Wave height'),
          ]),
        ]),
        mapNode('marine-overview', 'Marine overview'),
      ]),
      folderNode('reports-only', 'Summary reports', [
        reportNode('daily-summary', 'Daily summary'),
      ]),
    ]
    const mapNodes = collectMapNodes(topology).map((entry) => entry.node)

    it('prefers the map panel of the same dashboard', () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: ['offshore-waves', 'air-pressure'],
          initialNodeId: 'estuary-currents',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('offshore-waves')
    })

    it("prefers the map of the report's own node of several maps", () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: ['offshore-waves', 'estuary-currents'],
          initialNodeId: 'estuary-currents',
        }),
      ).toBe('estuary-currents')
    })

    it('picks the node itself when not in a dashboard and the node has a map', () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: [],
          initialNodeId: 'marine-overview',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('marine-overview')
    })

    it('picks a sibling with a map before other branches of the parent', () => {
      expect(findNearestMapNodeInBranch(topology, 'estuary-report')?.id).toBe(
        'estuary-currents',
      )
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: [],
          initialNodeId: 'estuary-report',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('estuary-currents')
    })

    it("walks up to parents' other children when no sibling has a map", () => {
      expect(findNearestMapNodeInBranch(topology, 'offshore-report')?.id).toBe(
        'offshore-waves',
      )

      const withoutOffshoreMap: TopologyNode[] = [
        topology[0],
        folderNode('marine', 'Marine', [
          folderNode('offshore', 'Offshore', [
            reportNode('offshore-report', 'Offshore report'),
          ]),
          mapNode('marine-overview', 'Marine overview'),
        ]),
      ]
      expect(
        findNearestMapNodeInBranch(withoutOffshoreMap, 'offshore-report')?.id,
      ).toBe('marine-overview')
    })

    it('falls back to the last node chosen in the session, then the first map node, when the branch has no map', () => {
      expect(
        findNearestMapNodeInBranch(topology, 'daily-summary'),
      ).toBeUndefined()

      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: [],
          initialNodeId: 'daily-summary',
          sessionNodeId: 'offshore-waves',
        }),
      ).toBe('offshore-waves')

      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: [],
          initialNodeId: 'daily-summary',
        }),
      ).toBe('air-pressure')
    })

    it('keeps the last captured choice when reopened after a screenshot', () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeIds: ['estuary-currents'],
          initialNodeId: 'estuary-report',
          lastCapturedNodeId: 'offshore-waves',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('offshore-waves')
    })
  })

  describe('formatReportTimeStatus', () => {
    it('formats equal and differing map and report times in the display time zone', async () => {
      setDisplayTimeZone('Europe/Berlin')

      const equal = formatReportTimeStatus(
        new Date('2026-12-25T02:30:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(equal).toEqual({
        isSame: true,
        text: 'same time as the report',
      })

      const differentSameDay = formatReportTimeStatus(
        new Date('2026-12-25T02:00:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(differentSameDay).toEqual({
        isSame: false,
        text: 'Map 03:00, report 03:30',
      })

      const differentDay = formatReportTimeStatus(
        new Date('2026-12-24T17:00:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(differentDay.isSame).toBe(false)
      expect(differentDay.text).toBe(
        'Map 24 Dec 2026, 18:00, report 25 Dec 2026, 03:30',
      )

      await setI18nLanguage(i18n, 'de')
      expect(
        formatReportTimeStatus(
          new Date('2026-12-25T02:00:00.000Z'),
          new Date('2026-12-25T02:30:00.000Z'),
          translate,
        ).text,
      ).toBe('Karte 03:00, Bericht 03:30')
    })
  })

  describe('formatScreenshotCaption', () => {
    const context = {
      source: 'currents_3d',
      layerTitle: 'Tidal currents',
      moduleInstanceId: 'Estuary 3D',
      validTime: '2026-12-25T02:30:00.000Z',
    }
    const caption = (more: Partial<ScreenshotContext> = {}) =>
      formatScreenshotCaption(
        'Tidal currents',
        { ...context, ...more },
        translate,
      )

    beforeEach(() => setDisplayTimeZone('Europe/Berlin'))

    it('names the node, the source and the time in the display time zone', () => {
      expect(caption()).toBe(
        'Tidal currents, Estuary 3D, 25 Dec 2026, 03:30 CET',
      )
      expect(
        caption({ layerTitle: undefined, moduleInstanceId: undefined }),
      ).toBe('Tidal currents, currents_3d, 25 Dec 2026, 03:30 CET')
      expect(caption({ layerTitle: 'Regional model' })).toContain(
        'Tidal currents, Regional model, 25',
      )
    })

    it.each([
      [{ value: -5, unit: 'm', isDepth: false }, 'level -5 m'],
      [{ value: 5, unit: 'm', isDepth: true }, 'depth 5 m'],
      [{ value: -0, unit: 'm', isDepth: true }, 'depth 0 m'],
      [{ value: -2.5, unit: 'm', isDepth: false }, 'level -2.5 m'],
      [{ value: 0.995, isDepth: false }, 'level 0.995'],
      [{ value: 1000, unit: 'hPa', isDepth: false }, 'level 1000 hPa'],
    ])('writes the elevation %o as %s', (elevation, text) => {
      expect(caption({ elevation })).toContain(`, ${text}, 25 Dec`)
    })

    it('names what the user chose instead of the default', () => {
      expect(
        caption({
          aggregation: '3 hours',
          ensembleMember: '7',
          taskRun: {
            name: 'Morning run',
            timeZero: Date.parse('2026-12-25T00:00:00Z'),
          },
        }),
      ).toContain(
        'aggregation 3 hours, ensemble member 7, task run Morning run 25 Dec 2026, 01:00 CET, 25 Dec',
      )
      expect(caption({ aggregation: null })).toContain(', not aggregated,')
    })

    it('uses the notation of the language', async () => {
      await setI18nLanguage(i18n, 'de')
      const text = caption({
        elevation: { value: -2.5, unit: 'm', isDepth: false },
      })
      expect(text).toContain('Niveau -2,5 m')
      expect(text).toMatch(/MEZ|CET/)
    })
  })
})
