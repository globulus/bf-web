import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { catalogApi, errorMessage, type Category, type Product } from '../api/client'
import { formatMoney } from '../lib/money'
import { indexProducts, searchIndex } from '../lib/productSearch'

// The page searches the whole catalog in the browser, so it loads every page
// up front. catalog-service caps pageSize at 200. Past the cap, searching has
// to move to the server (SPK-0004, option A).
const PAGE_SIZE = 200
const MAX_PAGES = 10

interface Catalog {
  products: Product[]
  total: number
}

async function loadCatalog(): Promise<Catalog | { error: string }> {
  const fetchPage = (page: number) =>
    catalogApi.GET('/api/products', { params: { query: { page, pageSize: PAGE_SIZE } } })

  const first = await fetchPage(0)
  if (first.error || !first.data) return { error: errorMessage(first.error, 'Could not load products.') }

  const total = first.data.total ?? first.data.items?.length ?? 0
  const pages = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES)
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => fetchPage(i + 1)))
  const failed = rest.find((r) => r.error || !r.data)
  if (failed) return { error: errorMessage(failed.error, 'Could not load products.') }

  return { products: [first.data, ...rest.map((r) => r.data!)].flatMap((p) => p.items ?? []), total }
}

export default function ProductListPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Without categories the list still works; only category matching is lost.
    catalogApi
      .GET('/api/categories')
      .then(({ data }) => setCategories(data ?? []))
      .catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    let cancelled = false
    loadCatalog()
      .then((result) => {
        if (cancelled) return
        if ('error' in result) {
          setError(result.error)
          return
        }
        setError(null)
        setCatalog(result)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load products.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const categoryNames = useMemo(() => new Map(categories.map((c) => [c.id!, c.name])), [categories])
  const index = useMemo(() => indexProducts(catalog?.products ?? [], categoryNames), [catalog, categoryNames])
  const products = useMemo(
    () => searchIndex(index, query).filter((p) => categoryId === undefined || p.categoryId === categoryId),
    [index, query, categoryId],
  )

  // The list follows the text as it is typed; Search and Enter stay for those
  // who expect them, and only keep the page from submitting.
  function onSearch(event: FormEvent) {
    event.preventDefault()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setQuery('')
  }

  const loaded = catalog?.products.length ?? 0
  const filtered = query.trim() !== '' || categoryId !== undefined

  let status = ''
  if (catalog && products.length === 0) {
    status = query.trim() ? `No products match “${query.trim()}”.` : 'No products found.'
  } else if (catalog) {
    status = filtered ? `${products.length} of ${countOf(loaded)}` : countOf(loaded)
  }

  return (
    <section>
      <h1>Products</h1>
      <form className="toolbar" onSubmit={onSearch} role="search">
        <label className="search-field">
          Search
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Name, SKU or what it's for"
          />
        </label>
        <label>
          Category
          <select
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Search</button>
        <Link to="/orders/new" className="toolbar-end">
          Start an order →
        </Link>
      </form>

      <p role="status" aria-live="polite" className="search-status">
        {status}
      </p>
      {catalog && catalog.total > loaded && (
        <p className="search-cap">
          Only the first {loaded.toLocaleString('en-IE')} of {catalog.total.toLocaleString('en-IE')} products are
          searched.
        </p>
      )}

      {error && <p className="error">{error}</p>}
      {catalog === null && !error && <p>Loading…</p>}
      {products.length > 0 && (
        <table className="product-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Name</th>
              <th role="columnheader">SKU</th>
              <th role="columnheader">Category</th>
              <th role="columnheader" className="num">
                Price
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {products.map((p) => (
              <tr key={p.id} role="row" data-testid="product-row">
                <td role="cell" className="product-name">
                  {p.name}
                  {p.description && <span className="product-description">{p.description}</span>}
                </td>
                <td role="cell" className="product-sku">
                  {p.sku}
                </td>
                <td role="cell" className="product-category">
                  {p.categoryId === undefined ? '' : categoryNames.get(p.categoryId)}
                </td>
                <td role="cell" className="num product-price">
                  {formatMoney(p.price?.amount, p.price?.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function countOf(n: number): string {
  return n === 1 ? '1 product' : `${n} products`
}
