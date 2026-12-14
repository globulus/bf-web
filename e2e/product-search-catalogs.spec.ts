import { expect, test, type Page } from '@playwright/test'
import { serveCatalog, type ServedCategory, type ServedProduct } from './support/catalog-route'

// FR-0004 against made-up catalogs, served in place of catalog-service so
// each test has exactly the products its criterion's Examples name.

const categories: ServedCategory[] = [
  { id: 1, name: 'Coffee' },
  { id: 2, name: 'Grinders' },
  { id: 3, name: 'Brewing' },
  { id: 4, name: 'Accessories' },
  { id: 5, name: 'Other' },
  { id: 6, name: 'Teapots' },
]

function searchField(page: Page) {
  return page.getByRole('search').getByRole('searchbox', { name: 'Search' })
}

function statusLine(page: Page) {
  return page.getByRole('main').getByRole('status')
}

function productRows(page: Page) {
  return page.getByRole('main').getByTestId('product-row')
}

/** What a row reads: name, description, SKU, category and the served price. */
function rowText(p: ServedProduct): string {
  const category = categories.find((c) => c.id === p.categoryId)?.name ?? ''
  return `${p.name}${p.description ?? ''}${p.sku}${category}€10.00`
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function openProducts(page: Page, loaded: number) {
  await page.goto('/products')
  await expect(statusLine(page)).toHaveText(loaded === 1 ? '1 product' : `${loaded.toLocaleString('en-IE')} products`)
}

/** Types the text and checks the list shows exactly these products, in this order. */
async function expectShown(page: Page, typed: string, shown: ServedProduct[]) {
  await searchField(page).fill(typed)
  if (shown.length === 0) {
    await expect(productRows(page)).toHaveCount(0)
  } else {
    await expect(productRows(page)).toHaveText(shown.map(rowText))
  }
}

test.describe('FR-0004.AC-2 name, SKU, category and description', () => {
  const hand = { id: 4, name: 'Hand grinder', sku: 'GR-HAND-01', categoryId: 2, description: 'Steel burrs, 35 g hopper.' }
  const electric = {
    id: 5,
    name: 'Electric grinder',
    sku: 'GR-ELEC-02',
    categoryId: 2,
    description: '40 mm flat burrs, 30 settings.',
  }
  const dripper = { id: 6, name: 'Pour-over dripper', sku: 'BRW-V60-02', categoryId: 3, description: 'Ceramic, size 02.' }
  const filters = {
    id: 12,
    name: 'Paper filters (100)',
    sku: 'BRW-FILT-100',
    categoryId: 3,
    description: 'For the pour-over dripper.',
  }
  const press = { id: 7, name: 'French press 8 cup', sku: 'BRW-PRESS-8', categoryId: 3, description: 'Borosilicate glass.' }
  const scale = { id: 10, name: 'Coffee scale', sku: 'ACC-SCALE-1', categoryId: 4, description: 'With timer. 0.1 g resolution.' }
  const beans = {
    id: 2,
    name: 'Filter beans 250g',
    sku: 'BEAN-FLT-250',
    categoryId: 1,
    description: 'Light roast from Ethiopia. Floral.',
  }
  const oldModel = { id: 11, name: 'Hand grinder (old model)', sku: 'GR-HAND-00', categoryId: 2, active: false }
  const products: ServedProduct[] = [hand, electric, dripper, filters, press, scale, beans, oldModel]

  const table: [string, ServedProduct[]][] = [
    ['brewing', [press, filters, dripper]],
    ['burr', [electric, hand]],
    ['timer', [scale]],
    ['ethiopia', [beans]],
    ['v60', [dripper]],
    ['dripper', [dripper, filters]],
    ['grinder', [electric, hand]],
    ['pour dripper', [dripper, filters]],
    ['pour glass', []],
  ]

  test('each text of the first table shows exactly its products @FR-0004.AC-2 @smoke', async ({ page }) => {
    const served = await serveCatalog(page, products, categories)
    await openProducts(page, 7)

    for (const [typed, shown] of table) {
      await test.step(typed, () => expectShown(page, typed, shown))
    }
    await expect(productRows(page).filter({ hasText: 'Hand grinder (old model)' })).toHaveCount(0)
    // The inactive product stays out because the page asks for active ones only.
    expect(served.activeOnlyParams.every((p) => p === null || p === 'true')).toBe(true)
  })
})

test.describe('FR-0004.AC-3 case, accents and odd characters', () => {
  const espresso = { id: 1, name: 'Espresso beans 1kg', sku: 'S-1', categoryId: 5 }
  const cevapi = { id: 2, name: 'Ćevapi začin', sku: 'S-2', categoryId: 5 }
  const duvec = { id: 3, name: 'Đuveč', sku: 'S-3', categoryId: 5 }
  const sir = { id: 4, name: 'Sir s vrhnjem', sku: 'S-4', categoryId: 5, description: 'Za štrukle' }
  const kava = { id: 5, name: 'Kava', sku: 'S-5', categoryId: 5 }
  const arabica = { id: 6, name: '100% arabica', sku: 'S-6', categoryId: 5 }
  const robusta = { id: 7, name: 'Robusta', sku: 'S-7', categoryId: 5 }

  const groups: { products: ServedProduct[]; table: [string, ServedProduct[]][] }[] = [
    {
      products: [espresso],
      table: [
        ['ESPRESSO', [espresso]],
        ['éspresso', [espresso]],
        ['Espresso', [espresso]],
      ],
    },
    {
      products: [cevapi, duvec, sir, kava],
      table: [
        ['cevapi zacin', [cevapi]],
        ['duvec', [duvec]],
        ['ĐUVEČ', [duvec]],
        ['strukle', [sir]],
        ['káva', [kava]],
      ],
    },
    { products: [arabica, robusta], table: [['100%', [arabica]]] },
    {
      products: [espresso, robusta],
      table: [
        ['%', []],
        ['_', []],
      ],
    },
  ]

  for (const [i, group] of groups.entries()) {
    test(`second table, row group ${i + 1}: ${group.products.map((p) => p.name).join('; ')} @FR-0004.AC-3`, async ({
      page,
    }) => {
      await serveCatalog(page, group.products, categories)
      await openProducts(page, group.products.length)

      for (const [typed, shown] of group.table) {
        await test.step(typed, () => expectShown(page, typed, shown))
      }
    })
  }
})

test.describe('FR-0004.AC-4 name matches come first', () => {
  test('tea lists the third table in its Position order @FR-0004.AC-4', async ({ page }) => {
    const byPosition: ServedProduct[] = [
      { id: 7, name: 'Tea alpha', sku: 'S-7', categoryId: 5 },
      { id: 6, name: 'Tea uniform', sku: 'S-6', categoryId: 5 },
      { id: 5, name: 'Victor tea', sku: 'S-5', categoryId: 5 },
      { id: 4, name: 'Whisksteady', sku: 'S-4', categoryId: 5 },
      { id: 3, name: 'Xray', sku: 'TEA-1', categoryId: 5 },
      { id: 2, name: 'Yankee', sku: 'S-2', categoryId: 6 },
      { id: 1, name: 'Zulu', sku: 'S-1', categoryId: 5, description: 'has tea in it' },
    ]
    // Served in another order than the expected one, so the page must sort.
    await serveCatalog(page, [...byPosition].reverse(), categories)
    await openProducts(page, 7)

    await expectShown(page, 'tea', byPosition)
  })

  test('with two words a product ranks by its worst word, then by the sum @FR-0004.AC-4', async ({ page }) => {
    // Places: name starts 1, a word in the name starts 2, SKU 4, category 5,
    // description 6. [worst, sum] for "green tea" after each product.
    const byRank: ServedProduct[] = [
      { id: 1, name: 'Green tea', sku: 'S-1', categoryId: 5 }, // [2, 3]
      { id: 2, name: 'Green box', sku: 'TEA-9', categoryId: 5 }, // [4, 5]
      { id: 3, name: 'Box', sku: 'TEA-GREEN', categoryId: 5 }, // [4, 8]
      { id: 4, name: 'Green mug', sku: 'S-4', categoryId: 6 }, // [5, 6]: worse word, smaller sum
      { id: 5, name: 'Tea cup', sku: 'S-5', categoryId: 5, description: 'green' }, // [6, 7]
      { id: 6, name: 'Mint', sku: 'S-6', categoryId: 6, description: 'green leaves' }, // [6, 11]
    ]
    await serveCatalog(page, [...byRank].reverse(), categories)
    await openProducts(page, 6)

    await expectShown(page, 'green tea', byRank)
  })
})

/** 437 products named so that two share a name, at places 200 and 201 of name, id order. */
function catalogOf437(): ServedProduct[] {
  return Array.from({ length: 437 }, (_, i) => {
    const place = i + 1
    const name = place === 201 ? 'Product 0200' : `Product ${String(place).padStart(4, '0')}`
    // Ids not in name order, so the server's id tiebreak decides the shared name.
    return { id: 10_000 - place, name, sku: `P-${place}`, categoryId: 5 }
  })
}

/** Every product's row differs (its SKU is its own), so a product listed twice gives two equal rows. */
async function expectNoProductTwice(page: Page, rows: number) {
  await expect(productRows(page)).toHaveCount(rows)
  const texts = await productRows(page).allTextContents()
  expect(new Set(texts).size).toBe(rows)
}

/** Types the text and checks the list shows exactly these products, in any order. */
async function expectShownInAnyOrder(page: Page, typed: string, shown: ServedProduct[]) {
  await searchField(page).fill(typed)
  await expect(productRows(page)).toHaveCount(shown.length)
  for (const p of shown) {
    await expect(productRows(page).filter({ hasText: new RegExp(`^${escapeRegExp(rowText(p))}$`) })).toHaveCount(1)
  }
}

test.describe('FR-0004.AC-5 the whole catalog, each product once', () => {
  test('437 products: the 437th and the shared name are found, each product once @FR-0004.AC-5 @smoke', async ({
    page,
  }) => {
    const products = catalogOf437()
    const served = await serveCatalog(page, products, categories)
    await openProducts(page, 437)
    expect(served.pagesRequested.sort()).toEqual([0, 1, 2])

    await expectShown(page, 'Product 0437', [products[436]])
    await expectShownInAnyOrder(page, 'Product 0200', [products[199], products[200]])

    await searchField(page).fill('')
    await expect(statusLine(page)).toHaveText('437 products')
    await expectNoProductTwice(page, 437)
  })

  test('2,500 products: 2,000 are searched and a notice says so @FR-0004.AC-5', async ({ page }) => {
    const products = Array.from({ length: 2500 }, (_, i) => ({
      id: i + 1,
      name: `Item ${String(i + 1).padStart(4, '0')}`,
      sku: `I-${i + 1}`,
      categoryId: 5,
    }))
    const served = await serveCatalog(page, products, categories)
    await openProducts(page, 2000)

    await expect(page.getByRole('main').getByText('Only the first 2,000 of 2,500 products are searched.')).toBeVisible()
    expect(served.pagesRequested.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    await expect(productRows(page)).toHaveCount(2000)
    await searchField(page).fill('Item 2001')
    await expect(statusLine(page)).toHaveText('No product matches “Item 2001”.')
  })

  test('a product sorting first, added after page 0 is answered, lists no product twice @FR-0004.AC-5', async ({
    page,
  }) => {
    const products = catalogOf437()
    await serveCatalog(page, products, categories, {
      afterFirstPage: (catalog) => [...catalog, { id: 20_000, name: 'Aaa added first', sku: 'P-NEW', categoryId: 5 }],
    })
    await openProducts(page, 437)

    await expectNoProductTwice(page, 437)
    await expectShownInAnyOrder(page, 'Product 0200', [products[199], products[200]])
  })
})

test.describe('FR-0004.AC-6 numbers with a thousands separator', () => {
  test('1,250 products are counted as 1,250 @FR-0004.AC-6', async ({ page }) => {
    const products = Array.from({ length: 1250 }, (_, i) => ({
      id: i + 1,
      name: `Thing ${String(i + 1).padStart(4, '0')}`,
      sku: `T-${i + 1}`,
      categoryId: 5,
    }))
    await serveCatalog(page, products, categories)
    await page.goto('/products')
    await expect(statusLine(page)).toHaveText('1,250 products')

    await searchField(page).fill('thing')
    await expect(statusLine(page)).toHaveText('1,250 of 1,250 products')
    await searchField(page).fill('1250')
    await expect(statusLine(page)).toHaveText('1 of 1,250 products')
  })
})
