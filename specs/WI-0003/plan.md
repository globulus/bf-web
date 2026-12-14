# WI-0003 — Brew calculator page in the web shop

| | |
|---|---|
| Covers | `FR-0007.AC-1`, `FR-0007.AC-2`, `FR-0007.AC-3`, `FR-0007.AC-4`, `FR-0007.AC-5`, `FR-0007.AC-6`, `FR-0007.AC-7` |
| Kind | feature |
| Repo | web |
| Module(s) | app shell (`src/App.tsx`, `src/index.css`), new brew calculator (`src/lib/brew.ts`, `src/components/BrewCalculator.tsx`, `src/pages/BrewPage.tsx`) |
| Changes shared | none |
| Depends on | none |
| Estimated size | ~255 changed lines outside tests, generated files, `specs/` and `e2e/`: the sum of the Files rows' estimates |

## Summary

A new page at `/brew`, linked as "Brew calculator" in the header, where a
customer picks pour-over, French press or espresso, types how many
millilitres they want to drink (or, for espresso, how many shots), and is
told the grams of coffee and the water to pour (for espresso, the grams of
espresso in the cup). It runs only in the browser and sends no request. It
starts from spike SPK-0005's prototype: its sums module and tests as they
are, and its component restyled with the shop's CSS.

## From the spike

Spike: SPK-0005

- `src/brew.ts` → `src/lib/brew.ts`
- `src/brew.test.ts` → `src/lib/brew.test.ts`
- `src/BrewCalculator.tsx` → `src/components/BrewCalculator.tsx`
- `src/BrewCalculator.test.tsx` → `src/components/BrewCalculator.test.tsx`

The prototype's `main.tsx`, `index.html`, `scripts/`, `package.json`,
`package-lock.json`, `tsconfig.json` and `vite.config.ts` are throwaway and
are not taken (FR-0007, Context).

## Approach

Everything is in the web app; no service, contract or seed changes.

- **Sums** (`src/lib/brew.ts`): the prototype's pure
  `calculate(method, amount)` with the `RECIPES` table, taken over as it is.
  Checked against FR-0007's Examples by hand: the formulas are DEC-0024's
  (coffee = drink ÷ (ratio − 2), water = coffee × ratio, each rounded with
  `Math.round`, which rounds a half up for positive numbers: 63 ml
  pour-over → 4.5 → 5 g, 72 g), and the check order is DEC-0026's (empty,
  not a number, below range, above range, not whole — so espresso `250.5`
  says "Type at most 4 shots."). `NUMBER_PATTERN` uses `\d` without the `u`
  flag, so it matches Latin digits only (`٣٠٠` is refused); it accepts a
  leading `+` and a trailing `.` (DEC-0026). `1e3`, `0x10`, `1,5`,
  `Infinity` and `NaN` fail the pattern. Restyle it to the repo's style
  (single quotes, no semicolons, as `src/lib/cart.ts`); there is no
  formatter. Keep the `FAKED` comment's substance as a short comment that
  the values are DEC-0024's defaults pending Q-0008, so they can be changed
  in one place.
- **Component** (`src/components/BrewCalculator.tsx`): the prototype's
  `BrewCalculator`, a named export with no props, changed as follows:
  - Import from `'../lib/brew'`.
  - `messages` stays a module-level constant but is **not exported**
    (`eslint-plugin-react-refresh`'s `only-export-components`, in
    `reactRefresh.configs.vite`, `eslint.config.js:16`, flags a component
    file that exports anything else). Text stays English in the code
    (project constitution §4, DEC-0025).
  - Remove `assumedNote` and the paragraph that shows it (AC-5, DEC-0025).
  - Remove the component's own `<h2>` title and the `aria-labelledby` that
    points to it: the page holds the `<h1>` (below). The root becomes
    `<div className="brew-calculator">`.
  - Remove every inline `style`; use the class names below, styled in
    `src/index.css`.
  - The method choice: keep the native radios with one shared `name`, so
    Tab reaches the group and the arrow keys change the method; the
    `<fieldset>` gets `role="radiogroup"` and `aria-labelledby` the
    `<legend>`'s id (a `useId`), so it is a radio group named "Brewing
    method" (AC-7). The radio labels get `className="brew-method"`.
  - The amount field: keep `type="text"`, `inputMode="numeric"`,
    `autoComplete="off"`, `aria-invalid={!result.ok}` and the `<label
    htmlFor>` (DEC-0027). Replace the `<p>`/`<br />` wrapper by the
    label and input inside a `<div className="brew-amount">`.
  - The result `<div role="status" aria-live="polite"
    data-testid="brew-result">` stays, rendered from the first paint, so a
    screen reader announces its changes (AC-7). Its list gets
    `className="brew-result"`; the refusal `<p>` gets `className="error"`
    (the shop's existing class) and keeps `data-testid="brew-refusal"`.
  - Behaviour otherwise as the prototype: picking a method sets that
    method's starting amount (pour-over 250, French press 500, espresso 2,
    DEC-0023); the result updates on every change, with no button.
- **Page** (`src/pages/BrewPage.tsx`): a default export, as every page,
  rendering `<section><h1>Brew calculator</h1><BrewCalculator /></section>`
  (AC-1, AC-6: "one component that the page mounts").
- **App shell** (`src/App.tsx`): a `<NavLink to="/brew">Brew
  calculator</NavLink>` after "Orders", and `<Route path="/brew"
  element={<BrewPage />} />`. A direct load of `/brew` already works:
  nginx falls back to `index.html` (`nginx.conf.template:25-27`) and so
  does Vite's dev server.
- **Styles** (`src/index.css`): a short block under `.brew-calculator`:
  - `.brew-calculator fieldset`: no default border clutter beyond what
    reads as a group, `display: flex; flex-wrap: wrap; gap`; the radio
    labels (`.brew-method`) override the global `label` rule
    (`index.css:73-78`, a column flex at 0.85rem in the muted colour) with
    `flex-direction: row; align-items: center; gap: 0.35rem; font-size:
    1rem; color: inherit`.
  - `.brew-amount label` keeps the global label look; `.brew-amount
    input { font-size: 1rem; max-width: 100%; }`. The global `input`
    rule sets `font: inherit` (`index.css:80-85`), which would give the
    field the label's 0.85rem (13.6 px); `1rem` is 16 px because the root
    font size is not set (`index.css:1-9`), and the selector (0,1,1)
    outranks `input` (0,0,1) (AC-7, DEC-0027).
  - `.brew-result`: list without bullets, a little spacing; the strong
    label and the hint on one line, wrapping at 390 px.
  - `.brew-calculator { max-width: 32rem; }` so nothing is wider than the
    screen.

## Reuse

- Page shape as `src/pages/ProductListPage.tsx:106-108`
  (`<section><h1>…</h1>`), live region as its `role="status"
  aria-live="polite"` line (`ProductListPage.tsx:142-144`).
- Header link as the three existing `NavLink`s (`src/App.tsx:12-14`),
  which `index.css:29-39` already styles (`.active` underlined).
- `.error` (`index.css:105-107`) for the refusal message.
- Tests: Vitest + Testing Library + `user-event`, as
  `src/pages/ProductListPage.test.tsx`; `src/test/setup.ts` already runs
  `cleanup()` after each test, so the prototype's own
  `afterEach(cleanup)` is removed.
- No shared component, kit or API client is used: the calculator calls no
  endpoint (DEC-0022). No dependency is added: React, TypeScript, Vitest,
  Testing Library and `user-event` are in `package.json` already.

## Files

| File | Change |
|---|---|
| `src/lib/brew.ts` | new, from the spike: taken as it is (recipe table, `calculate`, refusal reasons); restyle to single quotes, no semicolons; reword the `FAKED` comment as "DEC-0024 defaults, pending Q-0008" (~100 lines) |
| `src/lib/brew.test.ts` | new, from the spike: keep its tests; add every row of FR-0007's first table (pour-over `250`, `400`, `333`, `63`, `50`, `1500`, `  450 `, `+300`; French press `500`, `350`, `54`, `1500`), every row of the second (`1`–`4` shots) and every row of the third as reasons (adds `0x10`, `1,5`, `"Infinity"`, `"NaN"` as text, `٣٠٠`, the pasted sentence, `123456789012345678901`, `5000`, espresso `two`, espresso `250.5` → `tooLarge`); a test that `"250."` is 250 (DEC-0026) (test, ~90 lines) |
| `src/components/BrewCalculator.tsx` | new, from the spike: import path, `messages` unexported, `assumedNote` and its paragraph removed, own `<h2>` removed, inline styles replaced by class names, fieldset made `role="radiogroup"` named by its legend, refusal with `className="error"`; restyle to the repo's quotes (~110 lines) |
| `src/components/BrewCalculator.test.tsx` | new, from the spike: keep its tests, drop `afterEach(cleanup)`; add: the starting state (Pour-over checked, field labelled "How much do you want to drink? (ml)" holding `250`, result "Coffee: 18 g" and "Water to pour: 286 g (286 ml)"); the full hint texts of AC-5 for pour-over 250, French press 500 and espresso 2, and no "assumed"/"Prototype"/ratio text; espresso → label "How many shots? (1–4)" holding `2`, no "Water" line, then French press → `500`, 42 g / 583 g; each third-table message by method shown exactly, with `aria-invalid="true"` on the field and no "Coffee"/"Water"/"NaN"/"Infinity", then a valid amount clears it to `"false"`; a pasted input (`user.paste`); the radio group named "Brewing method" (`getByRole('radiogroup', { name: 'Brewing method' })`), the field by its label with `inputmode="numeric"` and `type="text"`, the result with role `status` and `aria-live="polite"`; arrow keys on the focused radio change the method; `fetch` spied with `vi.spyOn(globalThis, 'fetch')` is never called (test, ~150 lines) |
| `src/pages/BrewPage.tsx` | new: default export, `<section>` with `<h1>Brew calculator</h1>` and `<BrewCalculator />` (~12 lines) |
| `src/App.tsx` | changed: import `BrewPage`; `NavLink` "Brew calculator" to `/brew` after "Orders"; `Route path="/brew"` (~3 lines) |
| `src/App.test.tsx` | new: renders `<App />` in a `MemoryRouter` at `/brew`; asserts the header link "Brew calculator" with `href="/brew"`, the heading "Brew calculator" and the default result; and that the link is marked active (`class` `active`) there (test, ~35 lines) |
| `src/index.css` | changed: the `.brew-calculator` block above (fieldset, `.brew-method`, `.brew-amount input` at `1rem`, `.brew-result`) (~30 lines) |
| `e2e/brew.spec.ts` | new (Feature QA): the E2E tests of the test plan, tagged with their criteria (~220 lines) |

Callers: none — no API contract or generated code changes.
Searches: rg "getByRole\('link'|navigation|NavLink|app-header" src e2e (no test asserts the header's links, so the new link breaks none); rg "font-size|input" src/index.css (the global `label` and `input` rules the calculator overrides).
Not changed: `src/main.tsx` (the `BrowserRouter` already covers the new route); `nginx.conf.template` and `vite.config.ts` (both already serve `index.html` for client routes); the products, order form and order list pages (DEC-0022: the calculator is not on product rows).

## Access

There are no accounts, roles or permissions in this product (project
constitution §4); the web shop acts as the customer `web-customer`.

| Screen, form or endpoint | Roles | Endpoints it calls | Permission | How each role has it |
|---|---|---|---|---|
| `/brew` page and its header link | any visitor (customer) | none (DEC-0022) | none | no login exists |

## Contracts

None. No endpoint, request or response changes; `openapi/` and
`src/api/` are untouched.

## Data

None. No database, migration or seed change; nothing is stored in the
browser either (FR-0007, Out of scope).

## Stop-and-ask items included

None. No dependency, migration, contract, permission, CI or build
configuration change.

## Translations

None. The product has no localisation mechanism; the text is English in
the code (project constitution §4, DEC-0025). All of it sits in the
component's `messages` object, plus the page heading and the header link.

## Test plan

Unit and component tests are the coder's; `e2e/brew.spec.ts` is Feature
QA's, run against the dev-env stack (`E2E_BASE_URL`), each test tagged with
its criterion (`@FR-0007.AC-N`) as `e2e/products.spec.ts` does.

| Criterion | Test type | Asserts | Example rows |
|---|---|---|---|
| `FR-0007.AC-1` | component (`src/components/BrewCalculator.test.tsx`), unit (`src/App.test.tsx`), E2E | Starting state: Pour-over checked in "Brewing method", field labelled "How much do you want to drink? (ml)" holds `250`, result "Coffee: 18 g" and "Water to pour: 286 g (286 ml)"; App at `/brew` shows heading "Brew calculator" and a header link to `/brew`. E2E: from `/products` click the header's "Brew calculator", URL is `/brew` with the heading and starting state; `page.goto('/brew')` directly shows the same | pour-over 250 |
| `FR-0007.AC-2` | unit (`src/lib/brew.test.ts`), E2E | Every first-table row gives its exact coffee and water, and water > drink; E2E: for each row, pick the method, `fill` the field, the result shows exactly that row's two lines with no button pressed | first table, all 12 rows |
| `FR-0007.AC-3` | unit, component, E2E | Shots 1–4 give their coffee and yield; picking Espresso changes the label to "How many shots? (1–4)" and puts `2` in the field; no "Water to pour" line; picking French press again puts `500` and shows 42 g / 583 g | second table, all 4 rows; French press 500 |
| `FR-0007.AC-4` | unit (reasons), component (messages, `aria-invalid`), E2E | Each third-table input, for its method, shows only its message, no "Coffee"/"Water" line, no `NaN`/`Infinity`, `aria-invalid="true"`; a valid amount after it shows the result and `aria-invalid="false"`. E2E: each row typed (`pressSequentially` after clearing) and, in another try, pasted (`page.keyboard.insertText`, which inserts as a paste does, or Chromium clipboard permissions and `ControlOrMeta+V`); the French press gets the pour-over rows' messages; console errors collected as `collectConsoleErrors` in `e2e/products.spec.ts` stay empty | third table, all 24 rows; French press with the pour-over rows |
| `FR-0007.AC-5` | component, E2E | The exact lines with hints: "Coffee: 18 g — Weigh the ground coffee.", "Water to pour: 286 g (286 ml) — The grounds keep some water, so you pour a little more than you drink."; French press 500 "Coffee: 42 g", "Water to pour: 583 g (583 ml)"; espresso 2 "Coffee: 36 g", "In the cup: 72 g of espresso — Stop the shot when the cup weighs this much."; no ratio (`1:16`, `1:14`) and no "assumed"/"Prototype" text on the page | pour-over 250, French press 500, espresso 2 |
| `FR-0007.AC-6` | component (fetch spy), unit (`src/lib/brew.test.ts` holds the first and second tables), E2E | No `fetch` call while switching methods and typing valid and invalid amounts; E2E: after the page has loaded, `page.on('request')` records nothing while switching the three methods and typing `400`, `abc`, `3`; code review sees `calculate` in `src/lib/brew.ts` apart from the component and one `<BrewCalculator />` mounted by `src/pages/BrewPage.tsx` | pour-over 400, `abc`, espresso 3 |
| `FR-0007.AC-7` | component, E2E | Radio group named "Brewing method"; field named by its label, `type="text"`, `inputmode="numeric"`; result role `status`, `aria-live="polite"`. E2E at 1280 px: Tab reaches the checked radio, ArrowRight/ArrowDown changes to French press (field `500`), Tab reaches the field, typing `350` shows 29 g / 408 g, with no mouse; at 390×844: `document.documentElement.scrollWidth <= window.innerWidth` and the calculator's bounding box inside the viewport, and the field's computed `font-size` ≥ 16 px at 390 px and at 1280 px. The screen reader announcement is checked by Feature QA by hand where a screen reader is at hand, else by the live region's role and `aria-live` | French press 350 |

## Risks and open points

- **Field font size below 16 px (fails AC-7).** Settled by the code: the
  global `input` rule's `font: inherit` takes the label's 0.85rem
  (`src/index.css:73-85`), so the plan sets `.brew-amount input {
  font-size: 1rem }`, more specific than `input`; the root font size is
  not changed anywhere in `src/index.css`, so `1rem` is 16 px. The E2E row
  of AC-7 measures it.
- **The header with a fourth link at 390 px (fails AC-7 by sideways
  scrolling).** It can't happen: `.app-header` is a flex row whose items
  shrink to their min-content (`src/index.css:15-22`); the nav's links are
  inline text that wraps, so its min-content is its longest word
  ("calculator", about 90 px with its margin), the brand about 95 px, plus
  the 2rem gap and 1.5rem padding each side: about 265 px, under 390 px.
  The header may take two lines on a phone; no header CSS is changed.
- **The radio group's name (fails AC-7).** A `<fieldset>` is role `group`,
  not `radiogroup`; the plan sets `role="radiogroup"` and names it with
  `aria-labelledby` the legend's id, which the component test asserts with
  `getByRole('radiogroup', { name: 'Brewing method' })` before anything
  else is built on it.
- **Lint.** `react-refresh/only-export-components` would flag the
  prototype's exported `messages`; the plan unexports it. TypeScript's
  `noUnusedParameters` (`tsconfig.app.json`) allows the prototype's `_n`
  parameter (a leading underscore). There are no size rules (`max-lines`)
  in `eslint.config.js`.
- **The recipe values are DEC-0024's defaults, pending Q-0008.** If the
  client changes them, only `RECIPES` and the tests' tables change.
- Behaviours searched for breakage: the header's links (`rg` above: no unit
  or E2E test asserts them) and the global `label`/`input` styles (scoped
  under `.brew-calculator`, so the other pages are unchanged).

## Out of scope

- A strength setting, other methods, cups or ounces, grind, time and
  temperature (DEC-0023).
- The calculator on product rows or pages, and in the mobile app
  (DEC-0022).
- Localisation of its text (project constitution §4).
- Remembering the last method or amount between visits.
