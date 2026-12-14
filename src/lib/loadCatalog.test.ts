import { beforeEach, describe, expect, it, vi } from 'vitest'
import { catalogGet, fail, manyProducts, ok, pagedProducts, resetApiMocks } from '../test/api-mock'
import { loadCatalog, MAX_PRODUCTS, PAGE_SIZE } from './loadCatalog'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<typeof import('../api/client')>()),
  catalogApi: { GET: vi.fn() },
  ordersApi: { GET: vi.fn(), POST: vi.fn() },
}))

type Query = { page?: number; pageSize?: number }

/** Answers GET /api/products from the given products, in pages. */
function serve(products: unknown[], total?: number) {
  const page = pagedProducts(products, total)
  catalogGet.mockImplementation((_path: string, init?: { params?: { query?: Query } }) =>
    page(init?.params?.query ?? {}),
  )
}

const queries = () => catalogGet.mock.calls.map(([, init]) => init.params.query)
const idsOf = (result: Awaited<ReturnType<typeof loadCatalog>>) =>
  'error' in result ? [] : result.products.map((p) => p.id)

describe('loadCatalog', () => {
  beforeEach(() => {
    resetApiMocks()
  })

  it('pages 200 at a time, the most catalog-service allows, capped at 2,000', () => {
    expect(PAGE_SIZE).toBe(200)
    expect(MAX_PRODUCTS).toBe(2000)
  })

  it('asks for pages 0, 1 and 2 for 437 products and returns them all', async () => {
    serve(manyProducts(437))

    const result = await loadCatalog()

    expect(queries()).toEqual([
      { page: 0, pageSize: 200 },
      { page: 1, pageSize: 200 },
      { page: 2, pageSize: 200 },
    ])
    expect(catalogGet.mock.calls.every(([path]) => path === '/api/products')).toBe(true)
    expect(result).toEqual({ products: manyProducts(437), total: 437 })
  })

  it('asks for one page only when the catalog fits in it', async () => {
    serve(manyProducts(3))

    const result = await loadCatalog()

    expect(queries()).toEqual([{ page: 0, pageSize: 200 }])
    expect(idsOf(result)).toEqual([1, 2, 3])
  })

  it('returns no products for an empty catalog', async () => {
    serve([])

    expect(await loadCatalog()).toEqual({ products: [], total: 0 })
    expect(queries()).toEqual([{ page: 0, pageSize: 200 }])
  })

  it('keeps both of two same-named products on either side of a page boundary, each once', async () => {
    const products = manyProducts(437)
    products[199] = { ...products[199], name: 'Shared name' }
    products[200] = { ...products[200], name: 'Shared name' }
    serve(products)

    const ids = idsOf(await loadCatalog())

    expect(ids).toHaveLength(437)
    expect(new Set(ids).size).toBe(437)
    expect(ids.filter((id) => id === 200 || id === 201)).toEqual([200, 201])
  })

  it('lists a product once when a product added after page 0 shifts the later pages', async () => {
    const before = manyProducts(437)
    const added = { id: 1000, sku: 'NEW-1', name: 'AAA first', active: true, categoryId: 1 }
    const first = pagedProducts(before)
    const after = pagedProducts([added, ...before])
    catalogGet.mockImplementation((_path: string, init: { params: { query: Query } }) =>
      init.params.query.page === 0 ? first(init.params.query) : after(init.params.query),
    )

    const result = await loadCatalog()

    // Page 1 now starts with the last product of page 0; the added product is
    // on page 0 only after a reload (DEC-0020).
    const ids = idsOf(result)
    expect(ids).toEqual(before.map((p) => p.id))
    expect(result).toMatchObject({ total: 437 })
  })

  it('keeps the first copy of a repeated product', async () => {
    const products = manyProducts(201)
    const repeated = { ...products[199], name: 'Changed later' }
    catalogGet.mockImplementation((_path: string, init: { params: { query: Query } }) =>
      init.params.query.page === 0
        ? ok({ items: products.slice(0, 200), total: 201, page: 0, pageSize: 200 })
        : ok({ items: [repeated], total: 201, page: 1, pageSize: 200 }),
    )

    const result = await loadCatalog()

    expect('error' in result ? [] : result.products.filter((p) => p.id === 200)).toEqual([products[199]])
  })

  it('stops after 10 pages for 2,500 products, and reports the whole total', async () => {
    serve(manyProducts(2500))

    const result = await loadCatalog()

    expect(queries().map((q) => q.page)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(idsOf(result)).toHaveLength(2000)
    expect(result).toMatchObject({ total: 2500 })
  })

  it("returns the server's message when page 0 is answered with an error", async () => {
    catalogGet.mockImplementation(() => fail(500, { error: 'internal', message: 'Database unavailable' }))

    expect(await loadCatalog()).toEqual({ error: 'Database unavailable' })
  })

  it("returns the server's message when a later page is answered with an error", async () => {
    const page = pagedProducts(manyProducts(437))
    catalogGet.mockImplementation((_path: string, init: { params: { query: Query } }) =>
      init.params.query.page === 2
        ? fail(500, { error: 'internal', message: 'Database unavailable' })
        : page(init.params.query),
    )

    expect(await loadCatalog()).toEqual({ error: 'Database unavailable' })
  })

  it('falls back to a fixed message for an error answer without one', async () => {
    catalogGet.mockImplementation(() => fail(502, undefined))

    expect(await loadCatalog()).toEqual({ error: 'Could not load products.' })
  })

  it('rejects when a page fails on the network', async () => {
    const page = pagedProducts(manyProducts(437))
    catalogGet.mockImplementation((_path: string, init: { params: { query: Query } }) =>
      init.params.query.page === 1 ? Promise.reject(new TypeError('Failed to fetch')) : page(init.params.query),
    )

    await expect(loadCatalog()).rejects.toThrow('Failed to fetch')
  })
})
