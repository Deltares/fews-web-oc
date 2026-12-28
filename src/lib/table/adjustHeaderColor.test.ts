// @vitest-environment jsdom
import { adjustMarkColor } from '@deltares/fews-web-oc-charts'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  adjustTableHeaderColor,
  resolveChartColorContext,
} from './adjustHeaderColor'

describe('adjustHeaderColor', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--canvas-fill')
    document.documentElement.style.removeProperty('--fews-chart-background')
    document.documentElement.style.removeProperty(
      '--fews-chart-tooltip-background',
    )
  })

  it('adjusts low-contrast series colours to match adjustMarkColor', () => {
    const context = {
      theme: 'dark' as const,
      background: 'rgb(54, 54, 54)',
      colorContrast: 'auto' as const,
    }
    const adjusted = adjustTableHeaderColor('#000080', context)
    expect(adjusted).toBe(adjustMarkColor('#000080', context))
    expect(adjusted).not.toBe('#000080')
  })

  it('keeps the original colour unchanged when colorContrast is none', () => {
    expect(
      adjustTableHeaderColor('#000080', {
        theme: 'dark',
        background: 'rgb(54, 54, 54)',
        colorContrast: 'none',
      }),
    ).toBe('#000080')
    expect(
      adjustTableHeaderColor(undefined, {
        theme: 'dark',
        background: '',
        colorContrast: 'auto',
      }),
    ).toBeUndefined()
  })

  it.each([
    'var(--series-color)',
    'currentColor',
    'light-dark(#000, #fff)',
    'CanvasText',
    'not-a-color',
  ])('keeps the original colour when adjustMarkColor rejects %s', (color) => {
    const context = {
      theme: 'dark' as const,
      background: 'rgb(54, 54, 54)',
      colorContrast: 'auto' as const,
    }
    expect(adjustTableHeaderColor(color, context, null)).toBe(color)
  })

  it('resolves element-dependent colours against an element before adjusting', () => {
    const host = document.createElement('div')
    document.body.append(host)
    try {
      const context = {
        theme: 'dark' as const,
        background: 'rgb(54, 54, 54)',
        colorContrast: 'auto' as const,
      }
      expect(
        adjustTableHeaderColor('var(--missing-series-color)', context, host),
      ).toBe('var(--missing-series-color)')
    } finally {
      host.remove()
    }
  })

  it('reads chart background and tooltip background CSS tokens from the element', () => {
    const host = document.createElement('div')
    host.style.setProperty('--canvas-fill', 'rgb(54, 54, 54)')
    host.style.setProperty('--fews-chart-tooltip-background', '#111111')
    document.body.append(host)
    try {
      expect(resolveChartColorContext('dark', 'auto', host)).toEqual({
        theme: 'dark',
        background: 'rgb(54, 54, 54)',
        tooltipBackground: '#111111',
        colorContrast: 'auto',
      })

      host.style.setProperty('--fews-chart-background', '#222222')
      expect(resolveChartColorContext('dark', 'auto', host)).toEqual({
        theme: 'dark',
        background: '#222222',
        tooltipBackground: '#111111',
        colorContrast: 'auto',
      })
    } finally {
      host.remove()
    }
  })

  it('leaves background empty and tooltipBackground undefined when tokens are unset', () => {
    const host = document.createElement('div')
    document.body.append(host)
    try {
      expect(resolveChartColorContext('light', 'auto', host)).toEqual({
        theme: 'light',
        background: '',
        tooltipBackground: undefined,
        colorContrast: 'auto',
      })
    } finally {
      host.remove()
    }
  })

  it.each(['auto', 'none'] as const)(
    'gives currentColor the muted colour that the plot draws with, contrast %s',
    (colorContrast) => {
      const context = {
        theme: 'light' as const,
        background: 'rgb(255, 255, 255)',
        colorContrast,
      }
      // jsdom does not resolve custom properties
      vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
        backgroundColor: 'rgb(90, 90, 90)',
      } as CSSStyleDeclaration)
      expect(
        adjustTableHeaderColor('currentColor', context, document.body),
      ).toBe(adjustMarkColor('rgb(90, 90, 90)', context))
      vi.restoreAllMocks()
    },
  )

  it('reads the tint of the future from where the plot takes it', () => {
    const host = document.createElement('div')
    host.style.setProperty('--ui-primary', '#0077bb')
    document.body.append(host)
    const tintOf = () =>
      resolveChartColorContext('light', 'auto', host, true).futureTint
    try {
      expect(
        resolveChartColorContext('light', 'auto', host),
      ).not.toHaveProperty('futureTint')
      // Without an opacity the library uses that of the plot
      expect(tintOf()).toStrictEqual({ color: '#0077bb' })

      host.style.setProperty('--fews-chart-future-tint', '#ff0000')
      host.style.setProperty('--fews-chart-future-tint-opacity', '20%')
      expect(tintOf()).toStrictEqual({ color: '#ff0000', opacity: 0.2 })

      host.style.setProperty('--fews-chart-future-tint-opacity', '0.5')
      expect(tintOf()).toStrictEqual({ color: '#ff0000', opacity: 0.5 })
    } finally {
      host.remove()
    }
  })
})
