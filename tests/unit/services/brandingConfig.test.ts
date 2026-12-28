import { describe, expect, it } from 'vite-plus/test'
import { parseBrandingConfig } from '@/services/useBranding/config'

const full = {
  $schema: './branding.schema.json',
  appName: '  Acme Flood Forecasting ',
  showAppNameInAppBar: true,
  logo: { light: 'branding/logo.svg', dark: 'branding/logo-dark.svg' },
  favicon: 'branding/favicon.ico',
  colors: {
    primary: '#0b6e4f',
    secondary: { light: '#e30613', dark: '#ff6b6b' },
  },
  appBar: {
    color: { light: 'primary', dark: '#0b3d2e' },
    image: 'branding/app-bar.jpg',
  },
  font: { family: '"Inter", sans-serif', url: 'https://fonts.test/inter.css' },
  loginBackground: '/images/login.jpg',
  shape: 'pill',
  shapeLocked: true,
  preset: 'fluent',
  presetLocked: false,
  border: 'bold',
  elevation: 'flat',
  buttonText: 'uppercase',
}

describe('parseBrandingConfig', () => {
  it.each([undefined, null, ''])('is empty for %j', (raw) => {
    expect(parseBrandingConfig(raw)).toEqual({ branding: {}, errors: [] })
  })

  it('reads every option', () => {
    expect(parseBrandingConfig(full)).toEqual({
      branding: {
        appName: 'Acme Flood Forecasting',
        showAppNameInAppBar: true,
        logo: { light: 'branding/logo.svg', dark: 'branding/logo-dark.svg' },
        favicon: 'branding/favicon.ico',
        colors: {
          primary: { light: '#0b6e4f' },
          secondary: { light: '#e30613', dark: '#ff6b6b' },
        },
        appBar: {
          color: { light: 'primary', dark: '#0b3d2e' },
          image: {
            light: 'branding/app-bar.jpg',
            dark: 'branding/app-bar.jpg',
          },
        },
        font: {
          family: '"Inter", sans-serif',
          url: 'https://fonts.test/inter.css',
        },
        loginBackground: '/images/login.jpg',
        shape: 'pill',
        shapeLocked: true,
        preset: 'fluent',
        presetLocked: false,
        border: 'bold',
        elevation: 'flat',
        buttonText: 'uppercase',
      },
      errors: [],
    })
  })

  it('reads a JSON string, as from a .env file', () => {
    expect(parseBrandingConfig(JSON.stringify(full))).toEqual(
      parseBrandingConfig(full),
    )
  })

  it('uses one logo for both themes and a font family as a string', () => {
    const { branding } = parseBrandingConfig({
      logo: 'logo.svg',
      font: 'Inter',
    })
    expect(branding.logo).toEqual({ light: 'logo.svg', dark: 'logo.svg' })
    expect(branding.font).toEqual({ family: 'Inter' })
  })

  it('reads a font url without a family, for the font of the preset', () => {
    const { branding, errors } = parseBrandingConfig({
      font: { url: 'fonts/rijkssans.css' },
    })
    expect(branding.font).toEqual({ url: 'fonts/rijkssans.css' })
    expect(errors).toEqual([])
  })

  it('trims image paths, so a full URL stays a full URL', () => {
    const { branding } = parseBrandingConfig({
      logo: { light: ' https://cdn.test/a.svg ', dark: ' b.svg' },
    })
    expect(branding.logo).toEqual({
      light: 'https://cdn.test/a.svg',
      dark: 'b.svg',
    })
  })

  it('reports invalid JSON and values that are not an object', () => {
    expect(parseBrandingConfig('{ appName: x }').errors[0]).toMatch(
      /^invalid JSON: /,
    )
    expect(parseBrandingConfig([1]).errors).toEqual(['expected an object'])
    expect(parseBrandingConfig(42).errors).toEqual(['expected an object'])
  })

  it('leaves out invalid options and keeps the valid ones', () => {
    const { branding, errors } = parseBrandingConfig({
      appName: '',
      showAppNameInAppBar: 'yes',
      logo: { dark: 'dark.svg' },
      colors: {
        primary: 'green',
        secondary: { light: '#e30613', dark: 'red', extra: 1 },
        tertiary: '#000',
      },
      font: {},
      shape: 'oval',
      border: 'thick',
      elevation: 3,
      buttonText: 'lowercase',
      shapeLocked: 1,
      colour: '#000',
    })
    expect(branding).toEqual({
      colors: { secondary: { light: '#e30613' } },
    })
    expect(errors).toEqual([
      '"appName" must be a non-empty string',
      '"showAppNameInAppBar" must be true or false',
      '"logo" must be a non-empty string or { "light": …, "dark": … }',
      '"colors.primary" must be a hex colour like "#0b6e4f" or { "light": …, "dark": … }',
      'unknown property "colors.secondary.extra"',
      '"colors.secondary.dark" must be a hex colour like "#0b6e4f"',
      'unknown property "colors.tertiary"',
      '"font" needs a "family" or a "url"',
      '"shape" must be one of "square", "rounded", "pill", got "oval"',
      '"border" must be one of "hairline", "normal", "bold", got "thick"',
      '"elevation" must be one of "raised", "flat", got 3',
      '"buttonText" must be one of "normal", "uppercase", got "lowercase"',
      '"shapeLocked" must be true or false',
      'unknown property "colour"',
    ])
  })

  describe('appBar', () => {
    const appBar = (value: unknown) => parseBrandingConfig({ appBar: value })

    it.each([
      ['#0b6e4f', { color: { light: '#0b6e4f' } }],
      ['primary', { color: { light: 'primary' } }],
      [
        { light: '#ffcc00', dark: 'primary' },
        { color: { light: '#ffcc00', dark: 'primary' } },
      ],
      [{ color: '#0b6' }, { color: { light: '#0b6' } }],
      [
        { image: { light: 'bar.jpg', dark: 'bar-dark.jpg' } },
        { image: { light: 'bar.jpg', dark: 'bar-dark.jpg' } },
      ],
    ])('reads %j', (value, expected) => {
      expect(appBar(value)).toEqual({
        branding: { appBar: expected },
        errors: [],
      })
    })

    it.each([
      [
        'navy',
        '"appBar" must be a hex colour like "#0b6e4f" or "primary" or { "light": …, "dark": … }',
      ],
      [
        { dark: '#000' },
        '"appBar" must be a hex colour, "primary", { "light": …, "dark": … } or { "color": …, "image": … }',
      ],
      [
        { light: '#fff', dark: 'secondary' },
        '"appBar.dark" must be a hex colour like "#0b6e4f" or "primary"',
      ],
      [
        { color: 'red', image: '' },
        '"appBar.color" must be a hex colour like "#0b6e4f" or "primary" or { "light": …, "dark": … }',
      ],
      [{ color: '#fff', height: 64 }, 'unknown property "appBar.height"'],
    ])('reports %j', (value, error) => {
      expect(appBar(value).errors).toContain(error)
    })

    it('keeps the valid part of an app bar', () => {
      expect(appBar({ light: '#fff', dark: 'secondary' }).branding).toEqual({
        appBar: { color: { light: '#fff' } },
      })
      expect(appBar({ color: 'red', image: '' }).branding).toEqual({})
      expect(appBar({ color: '#fff', height: 64 }).branding).toEqual({
        appBar: { color: { light: '#fff' } },
      })
    })
  })
})
