// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  collectMapNodes,
  findNearestDate,
  findNearestMapNodeInBranch,
  formatReportTimeComparison,
  formatScreenshotCaption,
  formatScreenshotNodeLabel,
  getElevationKind,
  resolveInitialScreenshotNodeId,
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
          dashboardMapNodeId: 'north-level',
          mapOfDashboardLabel: 'map of this dashboard',
        }),
      )
      expect(labels).toEqual([
        'Wind',
        'Water level · North Basin · map of this dashboard',
        'Water level · South Basin',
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
          dashboardMapNodeId: 'offshore-waves',
          initialNodeId: 'estuary-currents',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('offshore-waves')
    })

    it('picks the node itself when not in a dashboard and the node has a map', () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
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
          initialNodeId: 'daily-summary',
          sessionNodeId: 'offshore-waves',
        }),
      ).toBe('offshore-waves')

      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          initialNodeId: 'daily-summary',
        }),
      ).toBe('air-pressure')
    })

    it('keeps the last captured choice when reopened after a screenshot', () => {
      expect(
        resolveInitialScreenshotNodeId({
          roots: topology,
          mapNodes,
          dashboardMapNodeId: 'estuary-currents',
          initialNodeId: 'estuary-report',
          lastCapturedNodeId: 'offshore-waves',
          sessionNodeId: 'air-pressure',
        }),
      ).toBe('offshore-waves')
    })
  })

  describe('findNearestDate and formatReportTimeComparison', () => {
    it('picks the exact or nearest date, breaking ties toward the earlier time', () => {
      const dates = [
        new Date('2026-12-25T02:00:00.000Z'),
        new Date('2026-12-25T03:00:00.000Z'),
        new Date('2026-12-25T04:00:00.000Z'),
      ]

      expect(
        findNearestDate(
          dates,
          new Date('2026-12-25T03:00:00.000Z'),
        )?.toISOString(),
      ).toBe('2026-12-25T03:00:00.000Z')
      expect(
        findNearestDate(
          dates,
          new Date('2026-12-25T03:30:00.000Z'),
        )?.toISOString(),
      ).toBe('2026-12-25T03:00:00.000Z')
      expect(
        findNearestDate(
          dates,
          new Date('2026-12-25T03:45:00.000Z'),
        )?.toISOString(),
      ).toBe('2026-12-25T04:00:00.000Z')
      expect(
        findNearestDate([], new Date('2026-12-25T03:30:00.000Z')),
      ).toBeUndefined()
    })

    it('formats equal and differing map and report times in the display time zone', async () => {
      setDisplayTimeZone('Europe/Berlin')

      const equal = formatReportTimeComparison(
        new Date('2026-12-25T02:30:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(equal).toEqual({
        isSame: true,
        text: 'same time as the report',
      })

      const differentSameDay = formatReportTimeComparison(
        new Date('2026-12-25T02:00:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(differentSameDay).toEqual({
        isSame: false,
        text: 'Map 03:00, report 03:30',
      })

      const differentDay = formatReportTimeComparison(
        new Date('2026-12-24T17:00:00.000Z'),
        new Date('2026-12-25T02:30:00.000Z'),
        translate,
      )
      expect(differentDay.isSame).toBe(false)
      expect(differentDay.text).toBe('Map 24 Dec, 18:00, report 25 Dec, 03:30')

      await setI18nLanguage(i18n, 'de')
      expect(
        formatReportTimeComparison(
          new Date('2026-12-25T02:00:00.000Z'),
          new Date('2026-12-25T02:30:00.000Z'),
          translate,
        ).text,
      ).toBe('Karte 03:00, Bericht 03:30')
    })
  })

  describe('getElevationKind and formatScreenshotCaption', () => {
    it('distinguishes depth from elevation and includes the display time zone', async () => {
      setDisplayTimeZone('Europe/Berlin')

      expect(
        getElevationKind({ lowerValue: -20, upperValue: 0, unitSymbol: 'm' }),
      ).toBe('depth')
      expect(
        getElevationKind({ lowerValue: 0, upperValue: 20, units: 'Depth' }),
      ).toBe('depth')
      expect(
        getElevationKind({ lowerValue: 0, upperValue: 500, unitSymbol: 'm' }),
      ).toBe('elevation')

      const depthCaption = formatScreenshotCaption(
        'Tidal currents',
        {
          source: 'currents_3d',
          layerTitle: 'Tidal currents',
          moduleInstanceId: 'Estuary 3D',
          elevation: { value: -0, unit: 'm', kind: 'depth' },
          validTime: '2026-12-25T02:30:00.000Z',
        },
        translate,
      )
      expect(depthCaption).toBe(
        'Tidal currents, Estuary 3D, depth 0 m, 25 Dec 2026, 03:30 CET',
      )

      const elevationCaption = formatScreenshotCaption(
        'Air pressure',
        {
          source: 'pressure_grid',
          layerTitle: 'Regional forecast',
          elevation: { value: 150, unit: 'm', kind: 'elevation' },
          validTime: '2026-12-25T02:00:00.000Z',
        },
        translate,
      )
      expect(elevationCaption).toBe(
        'Air pressure, Regional forecast, elevation 150 m, 25 Dec 2026, 03:00 CET',
      )

      const plainCaption = formatScreenshotCaption(
        'Rainfall',
        {
          source: 'radar_1h',
          validTime: '2026-12-25T02:00:00.000Z',
        },
        translate,
      )
      expect(plainCaption).toBe('Rainfall, radar_1h, 25 Dec 2026, 03:00 CET')

      await setI18nLanguage(i18n, 'de')
      const germanCaption = formatScreenshotCaption(
        'Strömung',
        {
          source: 'currents_3d',
          groupTitle: 'Ästuar 3D',
          elevation: { value: -5, unit: 'm', kind: 'depth' },
          validTime: '2026-12-25T02:30:00.000Z',
        },
        translate,
      )
      expect(germanCaption).toContain('Strömung, Ästuar 3D, Tiefe -5 m')
      expect(germanCaption).toMatch(/MEZ|CET/)
    })
  })
})
