import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { catalogApi, type Category, type Product } from '../api/client'
import { loadCatalog, MAX_PRODUCTS, type Catalog } from '../lib/loadCatalog'
import { formatMoney } from '../lib/money'
import { indexProducts, searchIndex } from '../lib/productSearch'

// The count line follows the text this long after the last keystroke, so a
// screen reader announces it once per pause rather than on every letter
// (DEC-0019).
const SETTLE_MS = 500

export default function ProductListPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [categoriesFailed, setCategoriesFailed] = useState(false)
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const [query, setQuery] = useState('')
  const [settledQuery, setSettledQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Without categories the list still works; only category names can't be
    // searched, and the page says so (DEC-0018).
    let cancelled = false
    catalogApi
      .GET('/api/categories')
      .then(({ data, error }) => {
        if (cancelled) return
        if (error || !data) {
          setCategoriesFailed(true)
          return
        }
        setCategories(data)
      })
      .catch(() => {
        if (!cancelled) setCategoriesFailed(true)
      })
    return () => {
      cancelled = true
    }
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

  useEffect(() => {
    const timer = setTimeout(() => setSettledQuery(query), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [query])

  const categoryNames = useMemo(() => new Map(categories.map((c) => [c.id!, c.name])), [categories])
  const index = useMemo(() => indexProducts(catalog?.products ?? [], categoryNames), [catalog, categoryNames])
  const products = useMemo(() => inCategory(searchIndex(index, query), categoryId), [index, query, categoryId])
  // What the count line reads out: the text as it stood when typing paused.
  const settledCount = useMemo(
    () =>
      settledQuery === query ? products.length : inCategory(searchIndex(index, settledQuery), categoryId).length,
    [index, settledQuery, query, products, categoryId],
  )

  // The list follows the text as it is typed; Search and Enter stay for those
  // who expect them, and only close a phone's keyboard (DEC-0015).
  function onSearch(event: FormEvent) {
    event.preventDefault()
    searchInput.current?.blur()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setQuery('')
  }

  const loaded = catalog?.products.length ?? 0
  const text = settledQuery.trim()
  const categoryName = categoryId === undefined ? undefined : categoryNames.get(categoryId)

  let status = ''
  if (catalog && loaded === 0) {
    status = 'No products found.'
  } else if (catalog && settledCount === 0) {
    if (categoryName === undefined) status = `No product matches “${text}”.`
    else if (text) status = `No product in “${categoryName}” matches “${text}”.`
    else status = `No product in “${categoryName}”.`
  } else if (catalog) {
    status = text || categoryId !== undefined ? `${formatCount(settledCount)} of ${countOf(loaded)}` : countOf(loaded)
  }

  return (
    <section>
      <h1>Products</h1>
      <form className="toolbar" onSubmit={onSearch} role="search">
        <label>
          Search
          <input
            ref={searchInput}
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
        <Link to="/orders/new" style={{ marginLeft: 'auto' }}>
          Start an order →
        </Link>
      </form>

      <p role="status" aria-live="polite" className="search-status">
        {status}
      </p>
      {categoriesFailed && <p className="notice">Category names can't be searched right now.</p>}
      {catalog && catalog.total > MAX_PRODUCTS && (
        <p className="notice">
          Only the first {formatCount(MAX_PRODUCTS)} of {formatCount(catalog.total)} products are searched.
        </p>
      )}

      {error && <p className="error">{error}</p>}
      {catalog === null && !error && <p>Loading…</p>}
      {products.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>SKU</th>
              <th>Category</th>
              <th className="num">Price</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} data-testid="product-row">
                <td className="product-name">
                  {p.name}
                  {p.description && <span className="product-description">{p.description}</span>}
                </td>
                <td>{p.sku}</td>
                <td>{p.categoryId === undefined ? '' : categoryNames.get(p.categoryId)}</td>
                <td className="num">{formatMoney(p.price?.amount, p.price?.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function inCategory(products: Product[], categoryId: number | undefined): Product[] {
  return categoryId === undefined ? products : products.filter((p) => p.categoryId === categoryId)
}

function formatCount(n: number): string {
  return n.toLocaleString('en-IE')
}

function countOf(n: number): string {
  return n === 1 ? '1 product' : `${formatCount(n)} products`
}
