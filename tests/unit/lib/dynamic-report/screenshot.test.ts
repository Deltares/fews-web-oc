// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { captureNodeScreenshot } from '@/lib/dynamic-report/screenshot'
import { convertSvgElementToImage, createExportableSvgElement } from '@/lib/svg'
import type { Map as MapLibreMap } from 'maplibre-gl'

vi.mock('@/lib/svg', () => ({
  createExportableSvgElement: vi.fn((svg: SVGSVGElement) => svg),
  convertSvgElementToImage: vi.fn(async () => new Image()),
}))

function setupMap(width = 800, height = 600) {
  const mapCanvas = document.createElement('canvas')
  mapCanvas.width = width
  mapCanvas.height = height
  let handler: (() => void) | undefined
  const map = {
    getCanvas: () => mapCanvas,
    loaded: vi.fn(() => true),
    on: vi.fn((_event: string, callback: () => void) => {
      handler = callback
    }),
    off: vi.fn(() => {
      handler = undefined
    }),
    triggerRepaint: vi.fn(() => handler?.()),
  }
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (callback) => callback(new Blob(['png'], { type: 'image/png' })),
  )
  return {
    map: map as unknown as MapLibreMap,
    mocks: map,
    mapCanvas,
    drawImage,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('captureNodeScreenshot', () => {
  it('takes no picture when the map changed before it is drawn', async () => {
    const { map, drawImage } = setupMap()
    await expect(
      captureNodeScreenshot(map, { isCurrent: () => false }),
    ).rejects.toThrow('The map changed during the capture')
    expect(drawImage).not.toHaveBeenCalled()
  })

  it.each([16 / 9, 4 / 3, 1, 3 / 4])(
    'sets the selected width for aspect ratio %s, including portrait output',
    async (ratio) => {
      const { map, mapCanvas, drawImage } = setupMap(
        1920,
        Math.round(1920 / ratio),
      )
      await captureNodeScreenshot(map, { width: 1280 })
      expect(drawImage).toHaveBeenCalledWith(
        mapCanvas,
        0,
        0,
        1280,
        Math.round((mapCanvas.height * 1280) / 1920),
      )
    },
  )

  it('sets the selected width even when the map source is smaller', async () => {
    const { map, mapCanvas, drawImage } = setupMap(320, 240)
    await captureNodeScreenshot(map, { width: 640 })
    expect(drawImage).toHaveBeenCalledWith(mapCanvas, 0, 0, 640, 480)
  })

  it.each([0, -1, NaN, Infinity])(
    'rejects invalid screenshot width %s',
    async (width) => {
      const { map } = setupMap()
      await expect(captureNodeScreenshot(map, { width })).rejects.toThrow(
        'Screenshot width must be positive',
      )
    },
  )

  it('copies the map during its render event and returns a PNG', async () => {
    const { map, mocks, mapCanvas, drawImage } = setupMap(3840, 2160)
    const blob = await captureNodeScreenshot(map)

    expect(blob.type).toBe('image/png')
    expect(drawImage).toHaveBeenCalledWith(mapCanvas, 0, 0, 1920, 1080)
    expect(mocks.triggerRepaint).toHaveBeenCalledOnce()
    expect(mocks.off).toHaveBeenCalledWith('render', expect.any(Function))
  })

  it.each([640, 1280, 1920])(
    'limits the output to %i pixels without changing its aspect ratio',
    async (maxDimension) => {
      const { map, mapCanvas, drawImage } = setupMap(3840, 1920)
      await captureNodeScreenshot(map, { maxDimension })
      expect(drawImage).toHaveBeenCalledWith(
        mapCanvas,
        0,
        0,
        maxDimension,
        maxDimension / 2,
      )
      const output = vi.mocked(HTMLCanvasElement.prototype.getContext).mock
        .instances[0]
      expect(output.width).toBe(maxDimension)
      expect(output.height).toBe(maxDimension / 2)
    },
  )

  it('does not enlarge a map smaller than the selected limit', async () => {
    const { map, mapCanvas, drawImage } = setupMap(320, 240)
    await captureNodeScreenshot(map, { maxDimension: 640 })
    expect(drawImage).toHaveBeenCalledWith(mapCanvas, 0, 0, 320, 240)
  })

  it('overlays a categorical colour legend at its map position, including labels and colours', async () => {
    const { map, mapCanvas, drawImage } = setupMap(1600, 1200)
    vi.spyOn(mapCanvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 50, 800, 600),
    )
    const legend = document.createElement('div')
    legend.innerHTML =
      '<p>Flood probability</p><div class="box" style="background-color: red"></div><div class="legend-label">High</div>'
    vi.spyOn(legend, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(110, 550, 200, 80),
    )
    for (const element of legend.querySelectorAll('*')) {
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(110, 550, 100, 20),
      )
    }
    const image = new Image()
    vi.mocked(convertSvgElementToImage).mockResolvedValueOnce(image)

    await captureNodeScreenshot(map, { legend, maxDimension: 800 })

    const svg = vi.mocked(convertSvgElementToImage).mock.calls[0][0]
    expect(svg.textContent).toContain('Flood probability')
    expect(svg.textContent).toContain('High')
    expect(svg.querySelector('rect')?.getAttribute('fill')).toBe(
      'rgb(255, 0, 0)',
    )
    expect(convertSvgElementToImage).toHaveBeenCalledWith(svg, [200, 80])
    expect(drawImage).toHaveBeenNthCalledWith(1, mapCanvas, 0, 0, 800, 600)
    expect(drawImage).toHaveBeenNthCalledWith(2, image, 10, 500, 200, 80)
  })

  it('includes an SVG gradient legend with its styles and leaves the original unchanged', async () => {
    const { map, mapCanvas, drawImage } = setupMap()
    vi.spyOn(mapCanvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 800, 600),
    )
    const legend = document.createElement('div')
    legend.innerHTML =
      '<svg><defs><linearGradient id="scale"><stop stop-color="red"/></linearGradient></defs><rect fill="url(#scale)"/><text style="fill: white; font-size: 13px">Rainfall (mm)</text></svg>'
    vi.spyOn(legend, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(5, 530, 300, 60),
    )
    const original = legend.innerHTML
    await captureNodeScreenshot(map, { legend })

    const svg = vi.mocked(convertSvgElementToImage).mock.calls[0][0]
    expect(svg.querySelector('linearGradient')).not.toBeNull()
    expect(svg.querySelector('rect')?.getAttribute('fill')).toBe('url(#scale)')
    expect(svg.querySelector('text')?.style.fill).toBe('rgb(255, 255, 255)')
    expect(svg.textContent).toContain('Rainfall (mm)')
    expect(legend.innerHTML).toBe(original)
    expect(drawImage).toHaveBeenNthCalledWith(
      2,
      expect.any(Image),
      5,
      530,
      300,
      60,
    )
  })

  it('draws the plate behind the legend', async () => {
    const { map, mapCanvas } = setupMap()
    vi.spyOn(mapCanvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 800, 600),
    )
    const legend = document.createElement('div')
    legend.style.backgroundColor = 'rgb(255, 255, 255)'
    legend.style.border = '1px solid rgb(0, 0, 0)'
    legend.innerHTML = '<figcaption>Depth [m]</figcaption><svg></svg>'
    vi.spyOn(legend, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(5, 530, 200, 60),
    )
    await captureNodeScreenshot(map, { legend })

    const svg = vi.mocked(convertSvgElementToImage).mock.calls[0][0]
    const plate = svg.querySelector('rect')!
    expect(plate.getAttribute('fill')).toBe('rgb(255, 255, 255)')
    expect(plate.getAttribute('stroke')).toBe('rgb(0, 0, 0)')
    expect(plate.getAttribute('width')).toBe('199')
    expect(svg.textContent).toContain('Depth [m]')
  })

  it('draws all of a scrolled legend that is taller than the map', async () => {
    const { map, mapCanvas, drawImage } = setupMap(400, 300)
    vi.spyOn(mapCanvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 300),
    )
    const legend = document.createElement('div')
    legend.style.maxHeight = '100px'
    legend.innerHTML = Array.from(
      { length: 24 },
      (_, i) => `<div class="legend-label">Class ${i + 1}</div>`,
    ).join('')
    document.body.append(legend)
    Object.defineProperties(legend, {
      scrollHeight: { value: 600 },
      clientHeight: { value: 100 },
    })
    vi.spyOn(legend, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(5, 150, 200, 100),
    )
    // The copy at full height has no layout in jsdom
    const rects = vi
      .spyOn(HTMLDivElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => new DOMRect(0, 0, 200, 600))
    const original = document.body.innerHTML

    await captureNodeScreenshot(map, { legend })

    const svg = vi.mocked(convertSvgElementToImage).mock.calls[0][0]
    expect(svg.textContent).toContain('Class 1')
    expect(svg.textContent).toContain('Class 24')
    expect(svg.getAttribute('viewBox')).toBe('0 0 200 600')
    // Scaled to the height of the map
    expect(drawImage).toHaveBeenNthCalledWith(
      2,
      expect.any(Image),
      5,
      0,
      100,
      300,
    )
    expect(document.body.innerHTML).toBe(original)
    rects.mockRestore()
    legend.remove()
  })

  it('reports a legend that is not ready rather than silently omitting it', async () => {
    const { map } = setupMap()
    const legend = document.createElement('div')
    await expect(captureNodeScreenshot(map, { legend })).rejects.toThrow(
      'legend has no visible screenshot area',
    )
  })

  it('rejects unloaded and empty maps', async () => {
    const { map, mocks } = setupMap()
    mocks.loaded.mockReturnValue(false)
    await expect(captureNodeScreenshot(map)).rejects.toThrow(
      'The map is not ready for a screenshot',
    )
    mocks.loaded.mockReturnValue(true)
    map.getCanvas().width = 0
    await expect(captureNodeScreenshot(map)).rejects.toThrow(
      'The map has no visible screenshot area',
    )
  })

  it('does not capture a map that starts loading before it renders', async () => {
    const { map, mocks, drawImage } = setupMap()
    mocks.triggerRepaint.mockImplementation(() => {
      mocks.loaded.mockReturnValue(false)
      const callback = mocks.on.mock.calls[0]?.[1]
      callback?.()
    })
    await expect(captureNodeScreenshot(map)).rejects.toThrow(
      'The map is not ready for a screenshot',
    )
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('places an exported chart below the map within the size limit', async () => {
    const { map, mapCanvas, drawImage } = setupMap(800, 600)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const chartImage = new Image()
    vi.mocked(convertSvgElementToImage).mockResolvedValueOnce(chartImage)

    await captureNodeScreenshot(map, {
      maxDimension: 800,
      chart: { svg, css: '.chart { color: red }', width: 800, height: 400 },
    })

    expect(createExportableSvgElement).toHaveBeenCalledWith(
      svg,
      '.chart { color: red }',
    )
    expect(convertSvgElementToImage).toHaveBeenCalledWith(svg, [640, 320])
    expect(drawImage).toHaveBeenNthCalledWith(1, mapCanvas, 0, 0, 640, 480)
    expect(drawImage).toHaveBeenNthCalledWith(2, chartImage, 0, 480, 640, 320)
  })

  it.each([640, 1280, 1920])(
    'limits the combined map and chart to %i pixels',
    async (maxDimension) => {
      const { map, mapCanvas, drawImage } = setupMap(3840, 1920)
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      await captureNodeScreenshot(map, {
        maxDimension,
        chart: { svg, css: '', width: 800, height: 400 },
      })
      const output = vi.mocked(HTMLCanvasElement.prototype.getContext).mock
        .instances[0]
      expect(output.width).toBe(maxDimension)
      expect(output.height).toBe(maxDimension)
      expect(drawImage).toHaveBeenNthCalledWith(
        1,
        mapCanvas,
        0,
        0,
        maxDimension,
        maxDimension / 2,
      )
      expect(drawImage).toHaveBeenNthCalledWith(
        2,
        expect.any(Image),
        0,
        maxDimension / 2,
        maxDimension,
        maxDimension / 2,
      )
    },
  )

  it('removes its listener when rendering times out', async () => {
    vi.useFakeTimers()
    const { map, mocks } = setupMap()
    mocks.triggerRepaint.mockImplementation(() => {})
    const result = captureNodeScreenshot(map, { renderTimeoutMs: 100 })
    const rejected = expect(result).rejects.toThrow(
      'Timed out waiting for the map to render',
    )
    await vi.advanceTimersByTimeAsync(100)
    await rejected
    expect(mocks.off).toHaveBeenCalledWith('render', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('propagates failures when copying the canvas', async () => {
    const { map, mocks, drawImage } = setupMap()
    drawImage.mockImplementation(() => {
      throw new DOMException('Canvas is tainted', 'SecurityError')
    })
    await expect(captureNodeScreenshot(map)).rejects.toThrow(
      'Canvas is tainted',
    )
    expect(mocks.off).toHaveBeenCalledOnce()
  })

  it('cleans up when map listener registration fails', async () => {
    vi.useFakeTimers()
    const { map, mocks } = setupMap()
    mocks.on.mockImplementation(() => {
      throw new Error('Map was removed')
    })
    await expect(captureNodeScreenshot(map)).rejects.toThrow('Map was removed')
    expect(vi.getTimerCount()).toBe(0)
    expect(mocks.off).toHaveBeenCalledOnce()
  })

  it('reports an encoding failure', async () => {
    const { map } = setupMap()
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(
      (callback) => callback(null),
    )
    await expect(captureNodeScreenshot(map)).rejects.toThrow(
      'Could not encode screenshot as PNG',
    )
  })

  it('rejects invalid screenshot options', async () => {
    const { map } = setupMap()
    await expect(
      captureNodeScreenshot(map, { maxDimension: 0 }),
    ).rejects.toThrow('Screenshot maximum dimension must be positive')
    await expect(
      captureNodeScreenshot(map, { renderTimeoutMs: 0 }),
    ).rejects.toThrow('Screenshot render timeout must be positive')
  })
})
