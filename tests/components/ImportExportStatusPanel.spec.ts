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
