import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Where tests/install.ts installs and builds the fixture */
export const fixtureRoot = join(tmpdir(), 'fews-web-oc-ui-fixture')

export const appPort = 6183
export const remotePort = 6184
export const webocPort = 6185
export const remoteUrl = `http://localhost:${remotePort}`
