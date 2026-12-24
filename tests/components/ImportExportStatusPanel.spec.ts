import { expect, test } from '@playwright/test'
import { expectNoViolations } from './axe'

const story = 'components/systemmonitor/ImportExportStatusControl/Panel'

for (const theme of ['light', 'dark']) {
  for (const density of ['compact', 'touch']) {
    test(`failed first and unavailable status, ${theme} ${density}`, async ({
      mount,
      page,
    }, testInfo) => {
      await mount(story, { theme, density })
      const frame = page.getByTestId('ui-frame')

      await expect(frame.getByRole('alert')).toHaveText(
        /^Export status not available since \d\d:\d\d$/,
      )
      await expect(frame.getByText(/^(Weather|Rainfall)$/)).toHaveText([
        'Weather',
        'Rainfall',
      ])
      await expect(frame).toHaveAttribute('data-theme', theme)
      await expectNoViolations(page, '[data-testid="ui-frame"]')
      await frame.screenshot({
        path: testInfo.outputPath(`${theme}-${density}.png`),
      })
    })
  }
}

for (const theme of ['light', 'dark']) {
  for (const density of ['compact', 'touch']) {
    test(`marks leave the chevron free, ${theme} ${density}`, async ({
      mount,
      page,
    }, testInfo) => {
      await mount(story, { theme, density })
      const triggers = page.getByRole('button', { name: /^More: / })
      await expect(triggers).toHaveCount(4)
      for (const trigger of await triggers.all()) {
        const chevron = (await trigger.locator('.mdi').first().boundingBox())!
        const marks = trigger.locator(
          '[data-name="ui-count-badge"], [data-testid="status-unavailable"]',
        )
        for (const mark of await marks.all()) {
          const box = (await mark.boundingBox())!
          expect(box.x).toBeGreaterThanOrEqual(chevron.x + chevron.width)
        }
      }
      await page
        .getByTestId('ui-frame')
        .screenshot({ path: testInfo.outputPath(`${theme}-${density}.png`) })
    })
  }
}
