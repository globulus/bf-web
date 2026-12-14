import { vi, type Mock } from 'vitest'
import { catalogApi, ordersApi } from '../api/client'

// Use together with this in the test file (vi.mock calls are hoisted, so they
// can't live in a helper):
//   vi.mock('../api/client', async (orig) => ({ ...(await orig()), catalogApi: { GET: vi.fn() }, ordersApi: { GET: vi.fn(), POST: vi.fn() } }))

export const catalogGet = catalogApi.GET as unknown as Mock
export const ordersGet = ordersApi.GET as unknown as Mock
export const ordersPost = ordersApi.POST as unknown as Mock

/** What openapi-fetch resolves to. */
export function ok<T>(data: T) {
  return Promise.resolve({ data, error: undefined, response: new Response(null, { status: 200 }) })
}

export function fail(status: number, error: unknown) {
  return Promise.resolve({ data: undefined, error, response: new Response(null, { status }) })
}

export function resetApiMocks() {
  vi.resetAllMocks()
}

export const sampleProducts = [
  { id: 1, sku: 'BEAN-1KG', name: 'Espresso beans 1kg', description: 'Dark roast for espresso.', active: true, categoryId: 1, price: { amount: 18.9, currency: 'EUR' } },
  { id: 2, sku: 'GR-100', name: 'Hand grinder', description: 'Steel burrs.', active: true, categoryId: 2, price: { amount: 64, currency: 'EUR' } },
  { id: 3, sku: 'SAMPLE-1', name: 'Free sample', active: true, categoryId: 1, price: undefined },
]

/** count made-up products "Product 1" … "Product N", category 1. */
export function manyProducts(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    sku: `MANY-${i + 1}`,
    name: `Product ${i + 1}`,
    active: true,
    categoryId: 1,
    price: { amount: 1, currency: 'EUR' },
  }))
}

/**
 * Answers GET /api/products from products in pages, as catalog-service does
 * (page from 0, total of all). total can be given larger than the list.
 */
export function pagedProducts(products: unknown[], total = products.length) {
  return (query: { page?: number; pageSize?: number }) => {
    const page = query.page ?? 0
    const pageSize = query.pageSize ?? 20
    const items = products.slice(page * pageSize, (page + 1) * pageSize)
    return ok({ items, total, page, pageSize })
  }
}
