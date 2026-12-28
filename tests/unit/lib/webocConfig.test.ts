import { describe, expect, it, vi } from 'vite-plus/test'
import { loadEnv } from 'vite-plus'
import { createWebOCConfig } from '../../../vite.shared'

vi.mock('vite-plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vite-plus')>()),
  loadEnv: vi.fn(),
}))

describe('development CSP FEWS sources', () => {
  it.each([
    ['https://example.test/FewsWebServices/', 'https://example.test'],
    ['http://example.test:8080/FewsWebServices/', 'http://example.test:8080'],
  ])('uses the origin of %s in every FEWS directive', (url, origin) => {
    vi.mocked(loadEnv).mockReturnValue({ VITE_FEWS_WEBSERVICES_URL: url })

    const config = createWebOCConfig(
      'development',
      './src/lib/moduleFederation/index.ts',
    )
    const policy = config.server.headers['content-security-policy']

    for (const directive of [
      'manifest-src',
      'font-src',
      'img-src',
      'style-src',
      'connect-src',
      'frame-src',
    ]) {
      const sources = policy
        .split('; ')
        .find((entry) => entry.startsWith(`${directive} `))
        ?.split(' ')
      expect(sources).toContain(origin)
    }
    expect(policy).not.toContain('/FewsWebServices')
  })

  it.each(['/FewsWebServices/', '//example.test/FewsWebServices/'])(
    'omits the relative FEWS URL %s',
    (url) => {
      vi.mocked(loadEnv).mockReturnValue({ VITE_FEWS_WEBSERVICES_URL: url })

      const config = createWebOCConfig(
        'development',
        './src/lib/moduleFederation/index.ts',
      )
      const policy = config.server.headers['content-security-policy']

      expect(policy).not.toContain('FewsWebServices')
    },
  )

  it('allows the FEWS URL to be omitted for runtime configuration', () => {
    vi.mocked(loadEnv).mockReturnValue({})

    expect(() =>
      createWebOCConfig('production', './src/lib/moduleFederation/index.ts'),
    ).not.toThrow()
  })

  it('rejects an invalid configured FEWS URL', () => {
    vi.mocked(loadEnv).mockReturnValue({
      VITE_FEWS_WEBSERVICES_URL: 'not a URL',
    })

    expect(() =>
      createWebOCConfig('development', './src/lib/moduleFederation/index.ts'),
    ).toThrow(TypeError)
  })
})
