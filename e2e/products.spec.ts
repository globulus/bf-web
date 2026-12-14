import { expect, test, type Page } from '@playwright/test'

// Needs the seed data from dev-env (seed.sh): 11 active products in 4
// categories, and "Hand grinder (old model)" inactive.

function searchField(page: Page) {
  return page.getByRole('search').getByRole('searchbox', { name: 'Search' })
}

function statusLine(page: Page) {
  return page.getByRole('main').getByRole('status')
}

function productRows(page: Page) {
  return page.getByRole('main').getByTestId('product-row')
}

function row(page: Page, name: string) {
  return productRows(page).filter({ has: page.getByRole('cell', { name: new RegExp(`^${name}`) }) })
}

async function openSeededProducts(page: Page) {
  await page.goto('/products')
  await expect(statusLine(page)).toHaveText('11 products')
  await expect(productRows(page)).toHaveCount(11)
}

/** Products requests the page sends from now on. */
function countProductRequests(page: Page) {
  const seen = { count: 0 }
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/products') seen.count += 1
  })
  return seen
}

/** Errors the page logs or throws from now on. */
function collectConsoleErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** Answers the page's own fetch of a path from inside the page, as the spike's tester did (plan, Risks). */
async function failFetchInPage(page: Page, path: string, failure: 'http-500' | 'network') {
  const answer =
    failure === 'http-500'
      ? `return new Response(JSON.stringify({ error: 'Internal Server Error', message: 'Database unavailable' }),
           { status: 500, headers: { 'Content-Type': 'application/json' } })`
      : `throw new TypeError('Failed to fetch')`
  await page.addInitScript(`
    const realFetch = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href)
      if (url.pathname === ${JSON.stringify(path)}) { ${answer} }
      return realFetch(input, init)
    }
  `)
}

test('product list shows seeded products with prices', async ({ page }) => {
  await page.goto('/products')

  await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible()
  await expect(page.getByTestId('product-row').first()).toBeVisible()
  await expect(page.getByRole('row', { name: /Espresso beans 1kg/ })).toContainText('€')
})

test('search narrows the list', async ({ page }) => {
  await page.goto('/products')
  await expect(page.getByTestId('product-row').first()).toBeVisible()

  await page.getByPlaceholder("Name, SKU or what it's for").fill('grinder')
  await page.getByRole('button', { name: 'Search' }).click()

  const rows = page.getByTestId('product-row')
  await expect(rows.first()).toContainText(/grinder/i)
  for (const text of await rows.allTextContents()) {
    expect(text.toLowerCase()).toContain('grinder')
  }
})

test.describe('FR-0004.AC-1 the list narrows as you type', () => {
  test('g, r, i narrow the list after each letter without a request @FR-0004.AC-1 @smoke', async ({ page }) => {
    await openSeededProducts(page)
    const requests = countProductRequests(page)
    const field = searchField(page)

    await field.pressSequentially('g')
    // Every active product but Tamper 58mm holds a g in one of its four texts.
    await expect(productRows(page)).toHaveCount(10)
    await expect(row(page, 'Tamper 58mm')).toHaveCount(0)

    await field.pressSequentially('r')
    await expect(productRows(page)).toHaveCount(2)
    await expect(row(page, 'Electric grinder')).toHaveCount(1)
    await expect(row(page, 'Hand grinder')).toHaveCount(1)

    await field.pressSequentially('i')
    await expect(field).toHaveValue('gri')
    await expect(productRows(page)).toHaveCount(2)
    await expect(row(page, 'Electric grinder')).toHaveCount(1)
    await expect(row(page, 'Hand grinder')).toHaveCount(1)
    await expect(statusLine(page)).toHaveText('2 of 11 products')

    await field.press('Enter')
    await expect(field).not.toBeFocused()
    await page.getByRole('search').getByRole('button', { name: 'Search' }).click()
    await expect(field).toHaveValue('gri')
    await expect(productRows(page)).toHaveCount(2)
    await expect(statusLine(page)).toHaveText('2 of 11 products')
    expect(requests.count).toBe(0)
  })

  test('Escape, the cleared field and spaces show the whole list again @FR-0004.AC-1', async ({ page }) => {
    await openSeededProducts(page)
    const field = searchField(page)

    await field.fill('burr')
    await expect(productRows(page)).toHaveCount(2)
    await field.press('Escape')
    await expect(field).toHaveValue('')
    await expect(productRows(page)).toHaveCount(11)

    await field.fill('burr')
    await expect(productRows(page)).toHaveCount(2)
    // The clear button of a search field empties it with an input event, as fill does.
    await field.fill('')
    await expect(productRows(page)).toHaveCount(11)
    await expect(statusLine(page)).toHaveText('11 products')

    await field.fill('burr')
    await expect(productRows(page)).toHaveCount(2)
    await field.fill('   ')
    await expect(productRows(page)).toHaveCount(11)
    await expect(statusLine(page)).toHaveText('11 products')
  })

  test('a picked category and the text combine @FR-0004.AC-1', async ({ page }) => {
    await openSeededProducts(page)
    const requests = countProductRequests(page)

    await page.getByRole('search').getByLabel('Category').selectOption('Grinders')
    await searchField(page).fill('hand')

    await expect(productRows(page)).toHaveCount(1)
    await expect(row(page, 'Hand grinder')).toHaveCount(1)
    await expect(statusLine(page)).toHaveText('1 of 11 products')
    expect(requests.count).toBe(0)
  })
})

test.describe('FR-0004.AC-6 what the search found is shown and announced', () => {
  test('descriptions under the names, counts and no-match messages @FR-0004.AC-6 @smoke', async ({ page }) => {
    await openSeededProducts(page)

    const beansCell = row(page, 'Filter beans 250g').getByRole('cell').first()
    await expect(beansCell).toHaveText('Filter beans 250gLight roast from Ethiopia. Floral.')
    // Under the name, smaller and in another (muted) colour than the name.
    const look = (await page.evaluate(`(() => {
      const cell = [...document.querySelectorAll('main [data-testid="product-row"] td')]
        .find((td) => td.textContent.startsWith('Filter beans 250g'))
      const description = [...cell.querySelectorAll('*')].find((el) => el.textContent === 'Light roast from Ethiopia. Floral.')
      const range = document.createRange()
      range.selectNodeContents(cell.firstChild)
      const name = range.getBoundingClientRect()
      const box = description.getBoundingClientRect()
      return {
        below: box.top >= name.bottom - 1,
        smaller: parseFloat(getComputedStyle(description).fontSize) < parseFloat(getComputedStyle(cell).fontSize),
        muted: getComputedStyle(description).color !== getComputedStyle(cell).color,
      }
    })()`)) as { below: boolean; smaller: boolean; muted: boolean }
    expect(look).toEqual({ below: true, smaller: true, muted: true })

    // Tamper 58mm has no description: its name cell holds the name alone, on one line.
    const tamperCell = row(page, 'Tamper 58mm').getByRole('cell').first()
    await expect(tamperCell).toHaveText('Tamper 58mm')
    const lines = await page.evaluate(`(() => {
      const cell = [...document.querySelectorAll('main [data-testid="product-row"] td')]
        .find((td) => td.textContent === 'Tamper 58mm')
      return cell.childElementCount
    })()`)
    expect(lines).toBe(0)

    await expect(statusLine(page)).toHaveAttribute('aria-live', 'polite')
    await searchField(page).fill('brewing')
    await expect(statusLine(page)).toHaveText('3 of 11 products')
    await expect(productRows(page)).toHaveCount(3)

    await searchField(page).fill('xyz')
    await expect(statusLine(page)).toHaveText('No product matches “xyz”.')
    await expect(productRows(page)).toHaveCount(0)
    await expect(searchField(page)).toHaveValue('xyz')

    await page.getByRole('search').getByLabel('Category').selectOption('Coffee')
    await searchField(page).fill('hand')
    await expect(statusLine(page)).toHaveText('No product in “Coffee” matches “hand”.')
    await expect(productRows(page)).toHaveCount(0)
    await expect(searchField(page)).toHaveValue('hand')
  })

  test('the count line changes once, 500 ms after the last letter @FR-0004.AC-6', async ({ page }) => {
    await openSeededProducts(page)
    await page.evaluate(`(() => {
      const status = document.querySelector('main [role="status"]')
      window.__statusChanges = []
      new MutationObserver(() => window.__statusChanges.push({ text: status.textContent, at: performance.now() }))
        .observe(status, { childList: true, subtree: true, characterData: true })
      window.__rowsAfterKey = []
      document.querySelector('main input[type="search"]').addEventListener('input', (event) => {
        const value = event.target.value
        window.__lastInputAt = performance.now()
        // Read the rows once React has rendered this letter.
        setTimeout(() => window.__rowsAfterKey.push([value, document.querySelectorAll('main [data-testid="product-row"]').length]), 0)
      })
    })()`)

    await searchField(page).pressSequentially('grinder', { delay: 50 })
    await expect(statusLine(page)).toHaveText('2 of 11 products')
    const lastKeyAt = (await page.evaluate('window.__lastInputAt')) as number
    // Give a second announcement time to come, if one were to.
    await expect
      .poll(() => page.evaluate('performance.now()') as Promise<number>, { timeout: 3000 })
      .toBeGreaterThan(lastKeyAt + 1000)

    const changes = (await page.evaluate('window.__statusChanges')) as { text: string; at: number }[]
    expect(changes.map((c) => c.text)).toEqual(['2 of 11 products'])
    expect(changes[0].at - lastKeyAt).toBeGreaterThanOrEqual(500)
    expect(await page.evaluate('window.__rowsAfterKey')).toEqual([
      ['g', 10],
      ['gr', 2],
      ['gri', 2],
      ['grin', 2],
      ['grind', 2],
      ['grinde', 2],
      ['grinder', 2],
    ])
  })
})

test.describe('FR-0004.AC-7 slow and failed loads', () => {
  test('burr typed while the list loads applies when it arrives @FR-0004.AC-7 @smoke', async ({ page }) => {
    const errors = collectConsoleErrors(page)
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      (url) => url.pathname === '/api/products',
      async (route) => {
        await released
        await route.continue()
      },
    )

    await page.goto('/products')
    await expect(page.getByRole('main').getByText('Loading…')).toBeVisible()
    await searchField(page).pressSequentially('burr')
    await expect(searchField(page)).toHaveValue('burr')
    await expect(page.getByRole('main').getByText('Loading…')).toBeVisible()
    release()

    await expect(productRows(page)).toHaveCount(2)
    await expect(row(page, 'Electric grinder')).toHaveCount(1)
    await expect(row(page, 'Hand grinder')).toHaveCount(1)
    await expect(statusLine(page)).toHaveText('2 of 11 products')
    expect(errors).toEqual([])
  })

  test('an HTTP 500 shows the server message and keeps the field @FR-0004.AC-7', async ({ page }) => {
    const errors = collectConsoleErrors(page)
    await failFetchInPage(page, '/api/products', 'http-500')

    await page.goto('/products')
    await expect(page.getByRole('main').getByText('Database unavailable', { exact: true })).toBeVisible()
    await expect(searchField(page)).toBeVisible()
    await searchField(page).fill('burr')
    await expect(searchField(page)).toHaveValue('burr')
    expect(errors).toEqual([])
  })

  test('a network failure says the products could not be loaded @FR-0004.AC-7', async ({ page }) => {
    const errors = collectConsoleErrors(page)
    await failFetchInPage(page, '/api/products', 'network')

    await page.goto('/products')
    await expect(page.getByRole('main').getByText('Could not load products.', { exact: true })).toBeVisible()
    await expect(searchField(page)).toBeVisible()
    expect(errors).toEqual([])
  })

  test('categories failing: whole list, a notice, descriptions still searched @FR-0004.AC-7', async ({ page }) => {
    const errors = collectConsoleErrors(page)
    await failFetchInPage(page, '/api/categories', 'http-500')
    const notice = page.getByRole('main').getByText("Category names can't be searched right now.", { exact: true })

    await openSeededProducts(page)
    await expect(notice).toBeVisible()

    await searchField(page).fill('burr')
    await expect(productRows(page)).toHaveCount(2)
    await expect(row(page, 'Electric grinder')).toHaveCount(1)
    await expect(row(page, 'Hand grinder')).toHaveCount(1)

    await searchField(page).fill('brewing')
    await expect(productRows(page)).toHaveCount(0)
    await expect(statusLine(page)).toHaveText('No product matches “brewing”.')
    await expect(notice).toBeVisible()
    expect(errors).toEqual([])
  })
})
