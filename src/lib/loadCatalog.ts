import { catalogApi, errorMessage, type Product } from '../api/client'

// The products page searches the whole catalog in the browser, so it loads
// every page up front. catalog-service caps pageSize at 200. Past the cap,
// searching has to move to the server (DEC-0012).
export const PAGE_SIZE = 200
const MAX_PAGES = 10
export const MAX_PRODUCTS = PAGE_SIZE * MAX_PAGES

export interface Catalog {
  products: Product[]
  /** Active products catalog-service holds, which can be more than were loaded. */
  total: number
}

/**
 * Loads the active catalog: page 0, then the other pages in parallel. Rejects
 * when a request fails on the network.
 */
export async function loadCatalog(): Promise<Catalog | { error: string }> {
  const fetchPage = (page: number) =>
    catalogApi.GET('/api/products', { params: { query: { page, pageSize: PAGE_SIZE } } })

  const first = await fetchPage(0)
  if (first.error || !first.data) return { error: errorMessage(first.error, 'Could not load products.') }

  const total = first.data.total ?? first.data.items?.length ?? 0
  const pages = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES)
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => fetchPage(i + 1)))
  const failed = rest.find((r) => r.error || !r.data)
  if (failed) return { error: errorMessage(failed.error, 'Could not load products.') }

  return { products: uniqueById([first.data, ...rest.map((r) => r.data!)].flatMap((p) => p.items ?? [])), total }
}

// A product added or removed while the pages load shifts the later pages, so
// one can come twice (DEC-0020). The first copy stays.
function uniqueById(products: Product[]): Product[] {
  const seen = new Set<number>()
  return products.filter((p) => {
    if (p.id === undefined) return true
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
}
