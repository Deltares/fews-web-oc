import { defineConfig, devices } from '@playwright/test'
import { CT_SERVER_PORT } from './vite.config-ct'

// A dedicated port, so an existing server is only reused when it is the
// component gallery and not, for example, the WebOC dev server on 5173
const galleryUrl = `http://localhost:${CT_SERVER_PORT}/playwright/gallery/index.html`

export default defineConfig({
  testDir: './tests/components',
  testMatch: '**/*.spec.ts',
  // The default path without the project name, so a screenshot does not depend
  // on the project its test is in
  snapshotPathTemplate:
    '{testDir}/{testFilePath}-snapshots/{arg}{-platform}{ext}',
  projects: [
    // The ui library, src/components/ui. In CI these tests only run for pull
    // requests that change it, see .github/workflows/playwright.yml
    { name: 'ui', testMatch: 'ui/**/*.spec.ts' },
    // All other components and views
    { name: 'app', testIgnore: 'ui/**' },
  ],
  fullyParallel: true,
  // Parallel workers share one Vite dev server, which then serves each story
  // several times slower than to a single worker
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Use every core of the CI runner; Playwright's default is half of them
  workers: process.env.CI ? '100%' : undefined,
  reporter: process.env.CI
    ? [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]]
    : 'html',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: galleryUrl,
    serviceWorkers: 'block',
    reuseContext: true,
  },
  webServer: {
    command: 'vite --config vite.config-ct.ts',
    url: galleryUrl,
    reuseExistingServer: !process.env.CI,
  },
})
