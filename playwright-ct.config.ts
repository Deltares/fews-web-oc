import { defineConfig, devices } from '@playwright/test'
import { CT_SERVER_PORT, IS_CT_PORT_REQUESTED } from './vite.config-ct'

// A dedicated port, so an existing server is only reused when it is the
// component gallery and not, for example, the WebOC dev server on 5173
const galleryUrl = `http://localhost:${CT_SERVER_PORT}/playwright/gallery/index.html`

// In CI the tests use a build of the gallery. The dev server sends every module
// as a request of its own, which each test repeats when it loads the gallery.
const useBuild = !!process.env.CI || !!process.env.CT_BUILD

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
  // The workers use every core of the CI runner, so a test can be slow there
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
    // Without the lock of Vite, so galleries can run on different ports. The build
    // keeps it: two at the same time would write to the same folder.
    command: useBuild
      ? 'vp build --config vite.config-ct.ts --logLevel warn && vp preview --config vite.config-ct.ts --bypass-lock'
      : 'vp dev --config vite.config-ct.ts --bypass-lock',
    url: galleryUrl,
    timeout: 120_000,
    // The server on the default port can be of another worktree, and a build can
    // be an old one. Only a port that is asked for is known to be the right one.
    reuseExistingServer: !useBuild && IS_CT_PORT_REQUESTED,
  },
})
