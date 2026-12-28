import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'
import {
  appPort,
  fixtureRoot,
  remotePort,
  remoteUrl,
  webocPort,
} from './tests/paths.ts'

// Built by tests/install.ts; the WebOC by `npm run build` in the repository
function preview(command: string, cwd: string, port: number, outDir: string) {
  return {
    // Without the lock: Vite allows one preview of the fixture, and here are two
    command: `npx ${command} preview --base / --outDir ${outDir} --port ${port} --strictPort --bypass-lock`,
    cwd,
    port,
    reuseExistingServer: false,
  }
}

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'] },
  projects: [
    {
      name: 'app',
      testMatch: 'app.spec.ts',
      use: { baseURL: `http://localhost:${appPort}` },
    },
    {
      name: 'weboc',
      testMatch: 'weboc.spec.ts',
      use: { baseURL: `http://localhost:${webocPort}` },
    },
  ],
  webServer: [
    preview('vite', fixtureRoot, appPort, 'dist'),
    {
      ...preview('vite', fixtureRoot, remotePort, 'dist-remote'),
      port: undefined,
      url: `${remoteUrl}/mf-manifest.json`,
    },
    {
      ...preview(
        'vp',
        resolve(import.meta.dirname, '../..'),
        webocPort,
        'dist',
      ),
      // The Content Security Policy must allow the style sheet of the remote
      env: { DEV_CSP_STYLE_SRC: remoteUrl },
    },
  ],
})
