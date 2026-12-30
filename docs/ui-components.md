# UI components: usage guidelines

Short rules for using and adding components of our ui library in
`src/components/ui` (ui-sdk.dev + Tailwind, epic #2411). Why it is built this
way is in [ADR 0001](adr/0001-ui-component-library.md).

## Using components

- **Import from the folder**, e.g.
  `import { UiMenu, UiMenuItem } from '@/components/ui/menu'`; single
  components such as `UiButton` from their `.vue` file.
- **Pick the opinionated component first.** `UiSelect`, `UiTextField`,
  `UiDatePicker`, `UiTree`, … take `items`, `label` and `v-model` like their
  Vuetify counterparts. Use the styled parts (`UiMenuTrigger`,
  `UiMenuContent`, …) only when you need another composition.
- **Every control has a name.** Give fields a `label` (or `aria-label` when
  there is no room for one), icon-only buttons a `label` (`UiIconButton`
  requires it and also shows it as a tooltip), trees, tab lists and toolbars an `aria-label`. Do not rely on
  a placeholder or an icon.
- **Colour is never the only signal.** A pressed chip shows a check mark, an
  invalid field an error text, the current tree item is bold.
- **Use tokens, not colours.** Style with the semantic tokens:
  `tw:bg-(--ui-surface)`, `tw:text-(--ui-muted)`,
  `tw:h-(--ui-control-height)`. They follow the theme (light/dark), the
  density (compact/comfortable/touch), the shape and the branding. A hard-coded
  colour or size breaks at least one of these.
- **Do not change the density or theme locally** unless a part of the page
  really differs: wrap it in `UiThemeProvider` or set `data-density` on the
  element.
- **Overlays.** Use `UiDialog` for modal tasks, `UiPopover` for a small
  non-modal form next to a button, `UiMenu` for a list of actions and
  `UiTooltip` for a short hint. They manage focus (into the overlay and back
  to the activator), Escape and outside presses; do not add your own
  handlers for these.
- **Keyboard.** Lists, trees, tabs, toolbars and menus are one tab stop with
  arrow keys, Home/End and typeahead inside (WAI-ARIA APG). Do not add
  `tabindex` to their items.
- **Touch.** In touch density controls are 44px. Small controls (clear
  buttons, steppers) get a 44px target from `touchTargetClasses()`; keep it
  when you write a new one. In a bar of 44px or more use `size="bar"` in place
  of `size="sm"`: it is as small for a mouse, and 44px high for touch. Give a bar
  that wraps `wrappingBarClasses`, so that its wider icon buttons do not cost
  it a row: a chart loses that height. In the row of a dashboard panel
  `usePanelRow` widens them once it is known which buttons fit. An area does
  not count where `overflow: hidden` cuts it off or a neighbour lies over it:
  put 12px between small controls of 32px, or let the areas meet in the
  middle. `measureTouchAreas` in `tests/components/touchAreas.ts` finds what a
  finger really hits; add a new bar to `TouchAreas.spec.ts`.

## Micro frontends

Most components are also in the package `@deltares/fews-web-oc-ui` for micro
frontends ([packages/ui](../packages/ui/README.md)).

- **Do not import app code** (stores, router, `vue-i18n`, Vuetify, services
  that know FEWS) in these components. Use `useUiI18n()` from
  `ui/config` for texts, and add new texts to `ui/config/messages.ts` in
  English and German. What the WebOC must provide goes into `configureUi`,
  such as the FEWS time for today (`getUiNow()`).
- **Export a new component** with one line in `packages/ui/src/index.ts`.
- Exported components, their props and the tokens in the README of the
  package are public: micro frontends depend on them.

## Now

Data is about the time of FEWS, which can differ from the computer, e.g. in a
replay or training. In components, views and lib Oxlint does not allow
`new Date()`, `Date.now()` and `DateTime.now()`, also in templates: use
`systemTimeAuthority.now()`, or `useNowDefault()` for a default that depends on
now, which waits for the first answer of FEWS. Timers, animations and cache
ages stay on the clock of the computer, with a commented
`oxlint-disable-next-line weboc/no-computer-clock`.

## Stories

Stories live next to the component as `*.story.ts` and are shown in the
component gallery: `npm run dev`, then open
`/playwright/gallery/index.html` (see `COMPONENT_TESTING.md`). The picker sets
theme, density, shape and preset for the whole page.

- Wrap the content of a story in `frame(props, …)` from `storyFrame.ts` and
  give it `props: frameProps`, so tests can pick the theme and density.
- Every component has a `Matrix` story, made with `matrixOf(StoryA, StoryB)`:
  the stories in light and dark, compact and touch next to each other. Add
  your new stories to it.
- Put state that a test checks in an `<output data-testid="…">`.

## Tests

- **Unit tests** (`tests/unit/components/Ui*.test.ts`, Vitest) for props,
  emits and logic.
- **Component tests** (`tests/components/ui/Ui*.spec.ts`, Playwright against the
  gallery) for what needs a browser: layout, focus, pointer and keyboard.
- **Accessibility** (`tests/components/ui/UiA11y.spec.ts`):
  - every `Matrix` story is checked with [axe](https://github.com/dequelabs/axe-core)
    (WCAG 2.2 A and AA),
  - menu, dialog, popover, tree, form inputs, date pickers and tabs are
    checked open, in all four combinations, and used with the keyboard only.

  Add a new component to the `matrices` list there; add a keyboard test and
  an `axeInEveryCombination` call when it is interactive.
- Use `analyze` or `expectNoViolations` from `tests/components/axe.ts` in
  other specs. It waits for overlay animations and ignores the known issues
  listed there: the contrast of some coloured text (a design decision that is
  still open) and a false positive of axe for expanded tree items. Do not add
  to that list to make a new test pass; fix the component.
- Run them with `npm run test:component:ui`, or only the accessibility tests
  with `npm run test:component:a11y`. In CI they only run for pull requests
  that change the ui library or something it uses: when a component or its
  story starts to use another file outside `src/components/ui`, add that file
  to the paths in `.github/workflows/playwright.yml`.

## Checklist for a new component

1. Tokens only, no colours or pixel sizes; works in all densities and both
   themes.
2. A name for every control; the ARIA pattern of ui-sdk kept intact.
3. A story in a `frame`, added to the `Matrix` story.
4. Unit tests, and component tests for keyboard and pointer.
5. Added to `UiA11y.spec.ts`; no axe violations.
6. Documented in the ADR when it changes a decision.
