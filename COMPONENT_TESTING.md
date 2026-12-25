# Component Testing Setup

This project uses Playwright component testing with a story gallery pattern. Components are tested in isolation against a small dev server without a dedicated component-testing runtime.

## Quick Start

### Run component tests
```bash
npm run test:component      # all
npm run test:component:ui   # the ui library: tests/components/ui
npm run test:component:app  # all other components and views
```

In CI, the tests of the ui library only run for pull requests that change it
(see `.github/workflows/playwright.yml`) and after every merge. Put a test in
`tests/components/ui` only if its stories are in `src/components/ui`.

### Run component tests in watch mode
```bash
npm run test:dev  # (runs vitest, not Playwright component tests)
```

For Playwright watch mode, use:
```bash
npx playwright test -c playwright-ct.config.ts --watch
```

### Run against the built gallery, like CI
```bash
CT_BUILD=1 npm run test:component
```
CI builds the gallery first (about 10 seconds) and serves the build, because the
dev server sends hundreds of separate modules to every test. Vue then runs in
production mode: a component that keeps updating itself is not stopped after 100
updates, as it is on the dev server.

Do not import source files by their URL in a test (`/src/...`): these only exist
on the dev server.

### Run in more than one worktree at the same time
```bash
CT_SERVER_PORT=6174 npm run test:component
```
The gallery is served on port 6173. When that is in use, e.g. by the tests of
another worktree, Playwright stops with a message instead of testing the code of
that worktree. Give each worktree its own port. A gallery that already runs on
the port you give is used for the tests, but not with `CT_BUILD=1`.

### View the gallery
Open your browser to `http://localhost:5173/playwright/gallery/index.html` while the dev server is running:
```bash
npm run dev
```

## How It Works

### Gallery
- Located at `playwright/gallery/` — serves stories at the URL `http://localhost:5173/playwright/gallery/index.html`
- Exposes `window.mount(params)` and `window.unmount()` for Playwright to control
- Automatically discovers all `.story.{ts,js,vue}` files under `src/`
- Includes app plugins: Vuetify, i18n, and Pinia

### Stories
Stories are component scenarios written next to your components:

**Using render functions** (`Button.story.ts`):
```typescript
import { defineComponent, h } from 'vue'
import Button from './Button.vue'

export const Primary = () => h(Button, { variant: 'primary' })
export const Disabled = () => h(Button, { disabled: true })
```

**Using single-file components** (`Button.primary.story.vue`):
```vue
<script setup lang="ts">
import Button from './Button.vue'
</script>

<template>
  <Button variant="primary" />
</template>
```

### Tests
Tests are standard Playwright tests in `tests/components/`:

```typescript
import { test, expect } from '@playwright/test'

test('Button should render with text', async ({ mount }) => {
  const component = await mount('general/Button/Primary')
  await expect(component).toContainText('Click me')
})
```

**Story ID naming:**
- Path under `src/` without `.story.*` extension + export name
- Example: `src/components/general/Button.story.ts` export `Primary` → `general/Button/Primary`

## Testing Patterns

### Chart heights

`components/charts/TimeSeriesChart` provides `OneChart`, `TwoCharts`,
`ThreeCharts`, `FourCharts`, and `FiveCharts` stories with mock data in an
852px container. With default plot sizing, three or more charts retain the
three-chart height and additional charts scroll rather than shrinking.
A single chart uses `max(50%, 400px)` rather than filling the container.
Explicit plot weights distribute the available canvas height proportionally,
excluding axes and legend space, without the default chart-height limits.
Vertical profiles retain their existing sizing.
`FourWeightedCharts` covers plot weights `1, 2, 2, 1` with overlay legends in
an 861px container. The layout test checks the heights of `.canvas > rect`,
not the outer SVG, and whether the container scrolls.
`FourWeightedChartsWithBrush` adds a 60px brush to each weighted chart. Its
regression test also requires the main canvases to retain the weight ratio.

Run the focused layout checks with:

```bash
npm run test:component -- timeSeriesChartLayout.spec.ts
```

### Shared elevation interactions (v5)

`charts/v5/TimeSeriesChartV5/SharedElevation` renders two vertical profiles
with independent x-scales and a shared elevation y-scale. The regression test
checks synchronized elevation crosshairs, y-based tooltips, box zoom, panning,
and double-click reset. Tooltip assertions require only the legend label and
measured value with its unit, without depth, coordinate prefixes, or mark IDs.
It also checks that delayed profile data and legend
entries appear in both subplots when the first profile's x-values reverse
with elevation. Profiles preserve point order rather than using the sorted
x-values required by the time-series store.

```bash
npm run test:component -- timeSeriesChartV5Elevation.spec.ts
```

### Callbacks and events
Create state inside the story and record it for assertions:

```typescript
// src/components/Counter.story.ts
export const Stateful = () => {
  const [count, setCount] = useState(0)
  return <>
    <Counter count={count} setCount={setCount} />
    <form hidden><input data-testid="count" readOnly value={String(count)} /></form>
  </>
}
```

```typescript
// tests/components/counter.spec.ts
test('click increments count', async ({ mount }) => {
  const component = await mount('Counter/Stateful')
  await component.locator('button').click()
  await expect(component.getByTestId('count')).toHaveValue('1')
})
```

### Prop transitions with `update()`
Test how components react to prop changes without remounting:

```typescript
const component = await mount('Input/Default', { value: 'Hello' })
await component.update({ value: 'World' })
await expect(component).toContainText('World')
```

### Screenshots
```typescript
await expect(component).toHaveScreenshot('button-primary.png')
```

## File Structure

```
playwright/
  gallery/
    index.html          # Gallery entry point
    main.ts            # Gallery implementation (resolves stories, mounts app)

tests/
  components/          # Component test files (*.spec.ts)
    ui/                # Tests of the ui library, src/components/ui
    HighlightMatch.spec.ts

src/
  components/
    general/
      Button.vue
      Button.story.ts  # Stories for Button
      ...
```

## Configuration

- `playwright-ct.config.ts` — Component testing configuration
  - Tests run against `http://localhost:5173/playwright/gallery/index.html`
  - `reuseContext: true` reuses browser context across tests (faster execution)
  - `serviceWorkers: 'block'` prevents service worker caching issues

## Tips

- **Eyeball your stories:** Open the gallery URL in a browser while developing to quickly review all component states
- **Keep stories simple:** Stories should be documentation of component scenarios; if they become complex, consider breaking them into smaller stories
- **Use TypeScript:** Stories can be typed for better prop inference in tests:
  ```typescript
  import type { WithTitle } from './Button.story'
  const component = await mount<typeof WithTitle>('Button/WithTitle', { title: 'Hello' })
  ```
- **Global providers:** For components requiring stores, routes, etc., they are already set up in the gallery (Vuetify, i18n, Pinia)

## References

- [Playwright Component Testing](https://playwright.dev/docs/test-components)
- [Vue Testing Guide](https://vuejs.org/guide/scaling-up/testing.html)

Guidelines for the ui library, its stories and accessibility tests: [docs/ui-components.md](docs/ui-components.md).
