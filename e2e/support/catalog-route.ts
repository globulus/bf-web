import type { Page, Route } from '@playwright/test'

// Serves a made-up catalog in place of catalog-service, so a test can check
// the products page against a catalog of the size and shape its criterion
// names (FR-0004). Answers as catalog-service does: active products only
// unless activeOnly=false, sorted by name then id, paged with the total.

export interface ServedProduct {
  id: number
  name: string
  sku: string
  categoryId?: number
  description?: string
  active?: boolean
}

export interface ServedCategory {
  id: number
  name: string
}

export interface ServeOptions {
  /** Called once, after page 0 is answered: the catalog the later pages come from. */
  afterFirstPage?: (products: ServedProduct[]) => ServedProduct[]
  /** Answers every products request this much later. */
  delayMs?: number
}

/** Page numbers of the products requests the page made, in order. */
export interface ServedCatalog {
  pagesRequested: number[]
  activeOnlyParams: (string | null)[]
}

export async function serveCatalog(
  page: Page,
  products: ServedProduct[],
  categories: ServedCategory[],
  options: ServeOptions = {},
): Promise<ServedCatalog> {
  const served: ServedCatalog = { pagesRequested: [], activeOnlyParams: [] }
  let catalog = products
  let firstPageAnswered = false

  await page.route(
    (url) => url.pathname === '/api/categories',
    (route) => route.fulfill({ json: categories }),
  )
  await page.route(
    (url) => url.pathname === '/api/products',
    async (route: Route) => {
      const url = new URL(route.request().url())
      const pageNo = Number(url.searchParams.get('page') ?? '0')
      const pageSize = Math.min(Number(url.searchParams.get('pageSize') ?? '20'), 200)
      const activeOnly = url.searchParams.get('activeOnly') !== 'false'
      served.pagesRequested.push(pageNo)
      served.activeOnlyParams.push(url.searchParams.get('activeOnly'))

      if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs))
      const visible = sortByNameThenId(catalog.filter((p) => !activeOnly || p.active !== false))
      const items = visible.slice(pageNo * pageSize, (pageNo + 1) * pageSize).map(toResponse)
      await route.fulfill({ json: { items, total: visible.length, page: pageNo, pageSize } })

      if (!firstPageAnswered && pageNo === 0) {
        firstPageAnswered = true
        if (options.afterFirstPage) catalog = options.afterFirstPage(catalog)
      }
    },
  )
  return served
}

function sortByNameThenId(products: ServedProduct[]): ServedProduct[] {
  return [...products].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id))
}

function toResponse(p: ServedProduct) {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    description: p.description ?? null,
    categoryId: p.categoryId ?? null,
    active: p.active ?? true,
    price: { amount: 10, currency: 'EUR' },
  }
}
