# WI-0002 — Search the web shop's product list as you type

| | |
|---|---|
| Covers | `FR-0004.AC-1`, `FR-0004.AC-2`, `FR-0004.AC-3`, `FR-0004.AC-4`, `FR-0004.AC-5`, `FR-0004.AC-6`, `FR-0004.AC-7` |
| Kind | feature |
| Repo | web |
| Module(s) | products page (`src/pages/ProductListPage.tsx`), `src/lib/` |
| Changes shared | none |
| Depends on | WI-0001 |
| Estimated size | ~395 changed lines outside tests, generated files, `specs/` and `e2e/`: the sum of the Files rows' estimates |

## Summary

On `/products` the customer types a few letters and the list narrows with
every letter, by the product's name, SKU, category name or description,
with name matches first. The page loads the whole active catalog (up to
2,000 products) once, page by page, and searches it in the browser; each
row shows the product's description under its name, and a count line tells
screen readers how many products are shown once typing pauses. This
changes the existing "Products page" feature (`repos/web/modules.md`); it
builds on the spike SPK-0004's prototype.

## From the spike

Spike: SPK-0004

- `src/lib/productSearch.ts`
- `src/lib/productSearch.test.ts`
- `src/test/api-mock.ts`
- `src/pages/ProductListPage.test.tsx`
- `src/pages/ProductListPage.tsx`
- `src/index.css`
- `e2e/products.spec.ts`

## Approach

All in the browser, against the catalog API as it is (DEC-0012); the only
server change is WI-0001's stable `name, id` order.

1. **Matcher** (`src/lib/productSearch.ts`, from the spike as it is): pure
   functions. `normalize` folds case and accents and `đ`→`d`;
   `indexProducts(products, categoryNames)` normalizes each product's four
   texts once; `searchIndex(index, text)` splits the text at whitespace,
   keeps a product when every word occurs literally (`%`, `_` included) in
   one of its four texts, and orders by worst place, then sum of places,
   then folded name (DEC-0013, DEC-0014). Blank text returns every product
   in the catalog's order.
2. **Loader** (new `src/lib/loadCatalog.ts`, lifted out of the spike's
   page and finished): `loadCatalog()` asks `GET /api/products` for page 0
   with `pageSize` 200 (catalog-service's maximum), reads `total`, then
   requests pages 1 … n−1 in parallel, n = min(ceil(total/200), 10). It
   keeps only the first copy of each product `id` while it assembles the
   list (DEC-0020). It returns `{ products, total }`, where `total` is the
   first page's `total`, or `{ error }` with the server's message
   (`errorMessage(error, 'Could not load products.')`) when any page fails.
   A rejected request (network failure) rejects, and the page shows
   'Could not load products.' as today. `activeOnly` is left to its
   default (`true`), so inactive products never arrive (AC-2).
3. **Page** (`src/pages/ProductListPage.tsx`, from the spike, finished):
   - loads the catalog once on mount (no request on typing, on Search or
     Enter, or on a category change); loads `GET /api/categories` once,
     and on an error answer or a rejected request sets
     `categoriesFailed` and shows the notice "Category names can't be
     searched right now." next to the count line (DEC-0018); the category
     filter then offers only "All";
   - the field (`type="search"`, label "Search", placeholder
     "Name, SKU or what it's for", `enterKeyHint="search"`) is enabled
     while loading; the visible list is `searchIndex(index, query)`
     filtered by the picked category, recomputed on every change
     (`useMemo`);
   - Search and Enter submit the form, which only prevents the default and
     blurs the field (a ref), so a phone's keyboard closes (DEC-0015);
     Escape empties the field; the native clear button of a
     `type="search"` field empties it through `onChange`;
   - the count line `<p role="status" aria-live="polite">` shows the
     count for the **settled** text: `settledQuery` follows `query` 500 ms
     after the field's last change (a `setTimeout` in an effect, cleared on
     every change), so the region's text changes once per pause
     (DEC-0019); loading and a category change update it at once, as they
     are not typing;
   - row: name, then `<span className="product-description">` only when
     the product has a description (no empty line for "Tamper 58mm");
   - the cap notice "Only the first 2,000 of 2,500 products are searched."
     shows when `total` > the number of products the cap allows
     (10 × 200), with both numbers formatted;
   - React keys are product ids, unique after the loader's de-duplication.
4. **Texts** (hard-coded English: the repo has no localization mechanism,
   project constitution §4), exactly:
   - count, nothing typed and no category: `N products` (`1 product`);
   - count while searching (text not blank, or a category picked):
     `N of M products`, M the number of products loaded;
   - no match, no category: `No product matches “TEXT”.`;
   - no match, a category picked: `No product in “CATEGORY” matches “TEXT”.`;
   - a category picked, no text, nothing in it: `No product in “CATEGORY”.`;
   - empty catalog: `No products found.` (as today);
   - every number through `toLocaleString('en-IE')` (`1,250 products`),
     the locale `formatMoney` already uses (`src/lib/money.ts`);
   - TEXT is the settled text trimmed; the field keeps what was typed.

## Reuse

- The spike's files (above) are the starting point; the Files table says
  what is left to do in each.
- API calls through `catalogApi` and `errorMessage`
  (`src/api/client.ts:9,24-31`); stale-response guard with a `cancelled`
  flag as `src/pages/OrderListPage.tsx:20-48` does.
- Tests mock `../api/client` as `src/pages/OrderFormPage.test.tsx:8-12`
  does, with the helpers of `src/test/api-mock.ts`.
- Styles: `.notice` and `.error` exist in `src/index.css:105-121`; the
  muted colour is `var(--muted)` (`src/index.css:7`).

## Files

| File | Change |
|---|---|
| `src/lib/productSearch.ts` | new, from the spike as it is: matcher (~124 lines) |
| `src/lib/productSearch.test.ts` | new, from the spike as it is; add the AC-2 first table and AC-4 third table as `it.each` rows exactly as the requirement's Examples give them (the spike's seed-word rows cover the first table only in part), and the second table's rows (`cevapi zacin`, `duvec`, `ĐUVEČ`, `strukle`, `káva`, `100%`, `%`, `_`) (~60 lines added, test) |
| `src/lib/loadCatalog.ts` | new: `loadCatalog()` moved out of the spike's page, plus de-duplication by `id` (keep the first copy) and the cap of 10 pages of 200; exports `PAGE_SIZE`, `MAX_PRODUCTS` (2,000) (~55 lines) |
| `src/lib/loadCatalog.test.ts` | new: pages 0..2 asked for 437 products; ids kept once when page 1 repeats the last product of page 0 (the AC-5 insertion case) and when two same-named products straddle the boundary; 2,500 total → pages 0..9 only, 2,000 products, `total` 2,500; an error answer on page 0 or a later page → `{ error: <server message> }`; a rejected page → rejects (~110 lines, test) |
| `src/pages/ProductListPage.tsx` | changed, from the spike; still to do: import the loader from `src/lib/loadCatalog.ts`; `categoriesFailed` and its notice (DEC-0018); blur on submit (DEC-0015); `settledQuery` with 500 ms for the count line (DEC-0019); the texts of Approach 4, with the category named and numbers through `toLocaleString('en-IE')`; cap notice from `total` > `MAX_PRODUCTS`; leave out the spike's explicit `role=` attributes on the table and the `toolbar-end` / `search-field` classes, which only served the phone layout (FR-0005, out of scope); keep the cell classes `product-name`, `product-description` (~200 lines) |
| `src/pages/ProductListPage.test.tsx` | changed, from the spike; still to do: the count line now settles after 500 ms, so the tests that read `role="status"` use fake timers (`vi.useFakeTimers({ shouldAdvanceTime: true })` and `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`) or wait for the text; new texts (`No product matches “xyz”.`, `No product in “Grinders” matches “free”.`); add tests: status text unchanged until 500 ms after the last of several keystrokes, then the final count once; thousands separator (`1,250 products` with 1,250 products); categories 500 → notice shown, `burr` still finds by description, a category-only word finds nothing with the notice still shown; Search and Enter send no request and change no rows, and blur the field; clear (empty `change` event) shows all; duplicate ids from the API listed once (~150 lines changed, test) |
| `src/test/api-mock.ts` | changed, from the spike as it is: `sampleProducts` with descriptions, `manyProducts`, `pagedProducts` (~30 lines, test support) |
| `src/index.css` | changed, from the spike; take only `.search-status` (muted, small) and `.product-description` (block, smaller, `var(--muted)`), and use the existing `.notice` for the cap and categories notices; leave out the spike's `@media (max-width: 600px)` block, `.toolbar-end` and `.search-field` (phone layout: FR-0005) (~15 lines) |
| `e2e/products.spec.ts` | changed, from the spike (Feature QA): update the placeholder in 'search narrows the list'; take the seed tests and fix their texts to Approach 4; drop the spike's 'on a phone' test (FR-0005); add the AC-1, AC-6 and AC-7 seed-stack tests of the Test plan (test) |
| `e2e/product-search-catalogs.spec.ts` | new (Feature QA): AC-2, AC-3, AC-4, AC-5 and AC-7 against catalogs served by `page.route` (test) |
| `e2e/support/catalog-route.ts` | new (Feature QA): `serveCatalog(page, products, categories, options)` answering `GET /api/products` in pages sorted by `name, id` with `total`, as catalog-service does, and `GET /api/categories`; options to change the list after page 0 is answered, to delay, and to fail (test) |

Callers: none — the `catalog-api` change of WI-0001 is a description
text only; the regenerated `src/api/generated/catalog.ts` changes a JSDoc
line and no type, and the orchestrator copies the spec and regenerates it
(task, D-405), so no file here changes for it.

Searches: rg "Name or SKU", rg sampleProducts, rg "api-mock",
rg "product-row", rg "No products found", rg "/api/products" src e2e,
rg "ProductListPage", rg "max-lines" (none: `eslint.config.js` sets no size
limits).

Not changed: `src/pages/OrderFormPage.test.tsx` (it uses `sampleProducts`,
which only gains `description`, so it passes as it is);
`src/pages/OrderFormPage.tsx` (its product list stays capped
at 100 and unfiltered: DEC-0011, FR-0004 Out of scope); the app's Products
tab (FR-0006).

## Access

| Screen, form or endpoint | Roles | Endpoints it calls | Permission | How each role has it |
|---|---|---|---|---|
| `/products` (search field, category filter, list) | customer (`web-customer`) | `GET /api/products` (pages 0..9, `pageSize` 200), `GET /api/categories` | none: the product has no login and no permissions (project constitution §4) | open, as today |

## Contracts

None changed by this item. It uses `GET /api/products` with `page` and
`pageSize` (no `q`, no `categoryId` any more) and relies on WI-0001's
`name, id` order; `ProductResponse.description` and `categoryId` are in
the spec already (`openapi/catalog.json`).

## Data

None.

## Stop-and-ask items included

- **The placeholder "Name or SKU" changes** to "Name, SKU or what it's
  for": the repo constitution's Don't touch list names it because E2E
  tests find the field by it; FR-0004's Context asks for the change, and
  this item updates `e2e/products.spec.ts` in the same change (dev-env's
  nightly runs those tests from web's `main`, `.github/workflows/e2e.yml`
  in dev-env, so nothing in dev-env changes).

## Translations

None: no localization mechanism (project constitution §4). New English
texts are listed in Approach 4.

## Test plan

Unit: `npm test`; lint `npm run lint`; build `npm run build`. E2E (Feature
QA): `E2E_BASE_URL=http://localhost:7080 npm run e2e` on the seeded stack
with WI-0001 merged.

| Criterion | Test type | Asserts | Example rows |
|---|---|---|---|
| `FR-0004.AC-1` | unit (`ProductListPage.test.tsx`) | `g`, `r`, `i` typed one at a time narrow the rows after each; one products request in all; category + text combine; Search and Enter change no rows and send no request; Escape, an emptied field (the clear button's `change` to `''`) and `   ` show all rows | spike's C-2 and C-8 tests |
| `FR-0004.AC-1` | E2E (`e2e/products.spec.ts`, seed) | `pressSequentially` `g`, `r`, `i`: rows narrow after each, no `/api/products` request after load; Enter and the Search button change nothing; Escape and the field's clear (fill `''`) and three spaces show all 11; "Grinders" + `hand` → Hand grinder only | seed |
| `FR-0004.AC-2` | unit (`productSearch.test.ts`) | every row of the first table, exact list in order; the inactive product is not in the API answer, so the page test asserts the request leaves `activeOnly` at its default | Examples, first table |
| `FR-0004.AC-2` | E2E (`e2e/product-search-catalogs.spec.ts`) | serve the first table's seven active products with categories 1–4; each typed text shows exactly its "Shown" column, in order; plus the seed run: `grinder` never shows "Hand grinder (old model)" | Examples, first table |
| `FR-0004.AC-3` | unit + E2E (`product-search-catalogs.spec.ts`) | each row of the second table, exactly | Examples, second table |
| `FR-0004.AC-4` | unit + E2E (`product-search-catalogs.spec.ts`) | `tea` lists the seven products in the "Position" order; a two-word case ranks by worst word, then sum | Examples, third table |
| `FR-0004.AC-5` | unit (`loadCatalog.test.ts`) | see Files row | 437; 2,500; insertion after page 0 |
| `FR-0004.AC-5` | E2E (`product-search-catalogs.spec.ts`) | 437 served products named so that two share a name at positions 200 and 201 in `name, id` order: typing the 437th's name finds it; the shared name finds both, each once; cleared: status `437 products`, no name twice in the rows; 2,500 served: status `2,000 products` and the notice `Only the first 2,000 of 2,500 products are searched.`; the insertion case: a product named to sort first joins the served list after page 0 is answered: no product listed twice | AC-5 |
| `FR-0004.AC-6` | unit (`ProductListPage.test.tsx`) | description under the name with class `product-description`, none for a product without one; status texts of Approach 4 incl. `1,250 products`; status changes once, 500 ms after the last keystroke | — |
| `FR-0004.AC-6` | E2E (`e2e/products.spec.ts`, seed) | Filter beans 250g shows "Light roast from Ethiopia. Floral." under its name, "Tamper 58mm" has no `.product-description`; status `11 products`, `brewing` → `3 of 11 products`, `xyz` → `No product matches “xyz”.`, "Coffee" + `hand` → `No product in “Coffee” matches “hand”.`; field keeps the text; `grinder` typed with `pressSequentially(…, { delay: 50 })`: a `MutationObserver` on the `status` element (installed with `page.evaluate` as a string, the e2e tests are type-checked without the DOM library) records one text change, to `2 of 11 products`, at least 500 ms after the last key, while rows narrowed after each key | seed |
| `FR-0004.AC-7` | unit (`ProductListPage.test.tsx`) | typing while loading applied on arrival; server message on an error answer; 'Could not load products.' on a rejected request; field present in both; categories failing → notice, `burr` finds both grinders, `brewing` none, notice still shown | spike's C-4 tests |
| `FR-0004.AC-7` | E2E (`e2e/products.spec.ts` and `product-search-catalogs.spec.ts`) | products request delayed (throttled): `burr` typed during "Loading…" → Electric grinder, Hand grinder on arrival; products answered 500 with `{ error, message: 'Database unavailable' }` → that message, field visible; network failure → 'Could not load products.', field visible; categories 500 → all rows, notice "Category names can't be searched right now.", `burr` finds both grinders, `brewing` finds none with the notice shown; in each, no `pageerror` and no `console` message of type `error` (see Risks) | AC-7 |

## Risks and open points

- **AC-7's "the browser console shows no error" and Chrome's own network
  line.** When a request is answered 500 or fails on the network, Chrome
  itself logs "Failed to load resource …" for it; no page code can stop
  that line, and Playwright reports it as a console `error`. The spike's
  tester saw no console error because they made the failures with a
  `fetch` override in an init script (SPK-0004 `tests.md:20`), which is
  how the criterion was observed. Settled for the tests: the E2E makes the
  500 and the network failure the same way (`page.addInitScript` replacing
  `window.fetch` for `/api/products` and `/api/categories`, as a string),
  and asserts no `pageerror` and no console `error` from the page. The
  product's part is that nothing it does logs an error: no unhandled
  rejection (the categories call gets a `.catch`, the loader's rejection
  is caught), no React key warning (ids de-duplicated). The maintainer is
  told in the planner's report.
- **The 500 ms announce delay and tests.** Every unit test that reads the
  `status` text must advance timers or wait; the spike's tests read it at
  once and would fail. Listed in the test file's row.
- **Paging in parallel during a change of the catalog.** With WI-0001's
  order, an insertion after page 0 shifts later pages by one; de-duplication
  drops the repeated product and the new one is missing until reload, as
  DEC-0020 accepts. `loadCatalog.test.ts` pins it.
- **Load time with 2,000 products** (10 requests, each with the
  server's per-product price query, SPK-0004 "What was not") is NFR-0001's
  to measure, not planned here.
- Size: no lint size rules in `eslint.config.js`; `ProductListPage.tsx`
  ends near 230 lines, which is why the loader moves to `src/lib/`.

## Out of scope

- The page on a phone's screen (FR-0005): the spike's phone CSS, explicit
  table roles and phone E2E test are not taken.
- Search in the mobile app (FR-0006); the order form's product list
  (DEC-0011); keywords, URL state, highlighting, suggestions.
- Searching in catalog-service (DEC-0012).
