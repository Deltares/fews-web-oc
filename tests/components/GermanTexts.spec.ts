import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { uiMessages } from '../../src/components/ui/config/messages'

// The screens that are used most show no fixed English text when the language
// is German: what they show is a text of de.json, or data of the story.

const story = 'locales/German/Screen'

type Messages = { [key: string]: string | Messages }

const de = JSON.parse(
  readFileSync(new URL('../../src/locales/de.json', import.meta.url), 'utf8'),
) as Messages

const listTexts = (messages: Messages): string[] =>
  Object.values(messages).flatMap((message) =>
    typeof message === 'string' ? message.split(' | ') : listTexts(message),
  )

/** The German texts, with room for the values of their parameters */
const germanTexts = [...listTexts(de), ...listTexts(uiMessages.de)]
  .filter((text) => /\p{L}/u.test(text.replaceAll(/\{\w+\}/g, '')))
  .map((text) => {
    const pattern = text
      .trim()
      .replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`)
      .replaceAll(/ ?\\\{\w+\\\}/g, '.*')
    return new RegExp(`^\\(?${pattern}\\)?$`, 'iu')
  })

/** Names that stay the same, numbers, times and dates */
const sameInGerman = [
  /^\P{L}+$/u,
  /^(Enter|Shift|Tab|Esc|Ctrl|Alt|Meta|T0|URL|FEWS PI|Delft-FEWS.*)$/,
  /^((Mo|Di|Mi|Do|Fr|Sa|So)\S*,? )?\d+\.? ?(\d+|\p{L}+)\.?( \d{4})?\P{L}*$/u,
]

/** Every text on the page, also those for a screen reader */
function readTexts(page: Page) {
  return page.evaluate(() => {
    const texts = new Set<string>()
    const add = (text: string | null) => {
      const trimmed = text?.replaceAll(/\s+/g, ' ').trim()
      if (trimmed) texts.add(trimmed)
    }
    for (const element of document.body.querySelectorAll('*')) {
      if (element.closest('script, style, output, [hidden]')) continue
      for (const name of ['aria-label', 'title', 'placeholder', 'alt']) {
        add(element.getAttribute(name))
      }
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) add(node.textContent)
      }
    }
    return [...texts]
  })
}

/** The keys that are shown depend on the platform */
function usePlatform(page: Page, platform: string) {
  return page.addInitScript((platform) => {
    Object.defineProperties(navigator, {
      platform: { get: () => platform },
      userAgentData: { get: () => undefined },
    })
  }, platform)
}

/** The texts that are neither German, nor one of the `data` of the story */
async function findOtherTexts(page: Page, data: RegExp[] = []) {
  const known = [...sameInGerman, ...data, ...germanTexts]
  const texts = await readTexts(page)
  expect(texts.length).toBeGreaterThan(2)
  return texts.filter((text) => !known.some((pattern) => pattern.test(text)))
}

for (const [platform, keys] of [
  ['MacIntel', '⌘K'],
  ['Linux x86_64', 'Ctrl+K'],
]) {
  test(`the page around the content, on ${platform}`, async ({
    mount,
    page,
  }) => {
    const data = [
      /^(Forecasts|Manual|Inland|Coastal|Inland – .*|Delft-FEWS Web OC logo)$/,
      /^\u2066(⌘K|Ctrl\+K)\u2069$/,
      /^Suchen \u2066(⌘K|Ctrl\+K)\u2069$/,
      /^Tastenkombinationen \(\u2066\?\u2069\)$/,
    ]
    await usePlatform(page, platform)
    await page.route('**/test-fews/**', (route) => route.fulfill({ json: {} }))
    await mount(story, { screen: 'layout' })
    await expect(page.getByRole('link', { name: 'Zum Inhalt' })).toBeAttached()
    await expect(page.getByText(keys)).toBeAttached()
    expect(await findOtherTexts(page, data)).toEqual([])
  })
}

test('the search dialog', async ({ mount, page }) => {
  const data = [/^(Rivers|Rhine|Meuse|Basin|Gauge \w)$/, /^\/topology\//]
  await mount(story, { screen: 'search' })
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
  await page.getByRole('combobox').fill('nichts')
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the log display with its filters', async ({ mount, page }) => {
  const data = [/^Message \d/, /^(Import|T0:? —)$/]
  await page.setViewportSize({ width: 1400, height: 800 })
  await mount(story, { screen: 'logs' })
  await expect(page.getByText('Import', { exact: true }).first()).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the side panel with the logs', async ({ mount, page }) => {
  const data = [
    /^(alex|Import|T0:? —)$/,
    /^(Newest|Oldest): /,
    /^(Pumping|Forecast|Gauge|Dike|Shift|Workflow|Missing) /,
  ]
  await mount(story, { screen: 'logPanel', width: 320 })
  await expect(page.getByText('Forecast approved')).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the actions of a log message', async ({ mount, page }) => {
  const data = [/^(alex|Send by mail|Water levels are rising .*)$/]
  await mount(story, { screen: 'logMessage', width: 480 })
  await page.getByRole('button', { name: 'Aktionen' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the time series table while it is edited', async ({ mount, page }) => {
  const data = [/^(Editable|Read-only) series$/]
  await mount(story, { screen: 'table', width: 700 })
  await page.getByRole('button', { name: 'Daten bearbeiten' }).click()
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the import and export status', async ({ mount, page }) => {
  const data = [
    /^(\/data\/)?(Weir|Bridge|Rainfall|10 minutes|Astronomic tide) \d+(\.nc)?$/,
    /^[\d-]+T[\d:]+Z$/,
  ]
  await mount(story, { screen: 'importStatus' })
  await expect(page.getByText('Weir 0').first()).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
})

test('the share menu', async ({ mount, page }) => {
  await mount(story, { screen: 'share', width: 400 })
  await expect(page.getByRole('switch').first()).toBeVisible()
  expect(await findOtherTexts(page)).toEqual([])
})

test('the settings menu', async ({ mount, page }) => {
  const data = [/^Alle Einstellungen \.\.\.$/, /^Favorit: /]
  await mount(story, { screen: 'settings' })
  await page.getByRole('button').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await findOtherTexts(page, data)).toEqual([])
  await page.getByRole('button', { name: 'Alle Einstellungen' }).click()
  await expect(page.getByRole('dialog', { name: 'Einstellungen' })).toHaveCount(
    1,
  )
  expect(await findOtherTexts(page, data)).toEqual([])
})
