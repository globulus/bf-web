import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { catalogGet, fail, manyProducts, ok, pagedProducts, resetApiMocks, sampleProducts } from '../test/api-mock'
import ProductListPage from './ProductListPage'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<typeof import('../api/client')>()),
  catalogApi: { GET: vi.fn() },
  ordersApi: { GET: vi.fn(), POST: vi.fn() },
}))

const categories = [
  { id: 1, name: 'Coffee', slug: 'coffee' },
  { id: 2, name: 'Grinders', slug: 'grinders' },
]

function renderPage() {
  return render(
    <MemoryRouter>
      <ProductListPage />
    </MemoryRouter>,
  )
}

/** Serves categories, and the given products in pages. */
function serve(products: unknown[], total?: number) {
  const page = pagedProducts(products, total)
  catalogGet.mockImplementation((path: string, init?: { params?: { query?: object } }) =>
    path === '/api/categories' ? ok(categories) : page(init?.params?.query ?? {}),
  )
}

const productCalls = () => catalogGet.mock.calls.filter(([path]) => path === '/api/products')
const rowNames = () =>
  screen.queryAllByTestId('product-row').map((row) => within(row).getAllByRole('cell')[0].firstChild?.textContent)
const searchBox = () => screen.getByRole('searchbox', { name: 'Search' })

describe('ProductListPage', () => {
  beforeEach(() => {
    resetApiMocks()
    serve(sampleProducts)
  })

  it('lists products with price and category', async () => {
    renderPage()

    expect(await screen.findByText('Espresso beans 1kg')).toBeInTheDocument()
    expect(screen.getByText('€18.90')).toBeInTheDocument()
    expect(screen.getAllByTestId('product-row')).toHaveLength(3)
    expect(screen.getAllByText('Grinders').length).toBeGreaterThan(0)
  })

  it('shows a dash for products without a price', async () => {
    renderPage()

    const row = (await screen.findByText('Free sample')).closest('tr')!
    expect(row).toHaveTextContent('—')
  })

  it('searches by text', async () => {
    renderPage()
    await screen.findByText('Espresso beans 1kg')

    await userEvent.type(screen.getByPlaceholderText("Name, SKU or what it's for"), 'grinder')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))

    expect(catalogGet).toHaveBeenCalledWith('/api/products', { params: { query: { page: 0, pageSize: 200 } } })
    expect(rowNames()).toEqual(['Hand grinder'])
  })

  it('shows the catalog error message', async () => {
    catalogGet.mockImplementation((path: string) =>
      path === '/api/categories' ? ok([]) : fail(500, { error: 'internal', message: 'Database unavailable' }),
    )

    renderPage()

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument()
    expect(searchBox()).toBeInTheDocument()
  })

  describe('matching what the product is for (C-1)', () => {
    it('shows each description under its name, and no empty line without one', async () => {
      renderPage()

      const espresso = (await screen.findByText('Espresso beans 1kg')).closest('td')!
      expect(within(espresso).getByText('Dark roast for espresso.')).toHaveClass('product-description')
      const sample = screen.getByText('Free sample').closest('td')!
      expect(sample.querySelector('.product-description')).toBeNull()
    })

    it('finds a product by a word in its description or its category', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await userEvent.type(searchBox(), 'burrs')
      expect(rowNames()).toEqual(['Hand grinder'])

      await userEvent.clear(searchBox())
      await userEvent.type(searchBox(), 'coffee')
      expect(rowNames()).toEqual(['Espresso beans 1kg', 'Free sample'])
    })
  })

  describe('narrowing as you type (C-2)', () => {
    it('narrows after every letter without asking the server again', async () => {
      serve([
        { id: 1, sku: 'P-1', name: 'Hand grinder', categoryId: 1 },
        { id: 2, sku: 'P-2', name: 'Green tea', categoryId: 1 },
        { id: 3, sku: 'P-3', name: 'Mug', categoryId: 1 },
        { id: 4, sku: 'P-4', name: 'Cup', categoryId: 1 },
      ])
      renderPage()
      await screen.findByText('Cup')

      await userEvent.type(searchBox(), 'g')
      expect(rowNames()).toEqual(['Green tea', 'Hand grinder', 'Mug'])
      await userEvent.type(searchBox(), 'r')
      expect(rowNames()).toEqual(['Green tea', 'Hand grinder'])
      await userEvent.type(searchBox(), 'i')
      expect(rowNames()).toEqual(['Hand grinder'])

      expect(productCalls()).toHaveLength(1)
    })

    it('puts name matches above description matches', async () => {
      serve([
        { id: 1, sku: 'P-1', name: 'Paper filters', description: 'For the pour-over dripper.', categoryId: 1 },
        { id: 2, sku: 'P-2', name: 'Pour-over dripper', categoryId: 1 },
      ])
      renderPage()
      await screen.findByText('Paper filters')

      await userEvent.type(searchBox(), 'dripper')

      expect(rowNames()).toEqual(['Pour-over dripper', 'Paper filters'])
    })
  })

  describe('empty, wrong and slow cases (C-4)', () => {
    it.each(['xyz', '%', '_'])('shows no rows and says so for "%s", keeping the text', async (text) => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await userEvent.type(searchBox(), text)

      expect(screen.queryAllByTestId('product-row')).toHaveLength(0)
      expect(screen.getByRole('status')).toHaveTextContent(`No products match “${text}”.`)
      expect(searchBox()).toHaveValue(text)
    })

    it('shows everything again for spaces only, and after Escape', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await userEvent.type(searchBox(), '   ')
      expect(screen.getAllByTestId('product-row')).toHaveLength(3)

      await userEvent.type(searchBox(), 'xyz')
      expect(screen.queryAllByTestId('product-row')).toHaveLength(0)
      await userEvent.type(searchBox(), '{Escape}')
      expect(searchBox()).toHaveValue('')
      expect(screen.getAllByTestId('product-row')).toHaveLength(3)
    })

    it('takes typing while loading and applies it when the list arrives', async () => {
      let arrive: (value: unknown) => void = () => {}
      catalogGet.mockImplementation((path: string) =>
        path === '/api/categories'
          ? ok(categories)
          : new Promise((resolve) => {
              arrive = resolve
            }),
      )
      renderPage()

      expect(screen.getByText('Loading…')).toBeInTheDocument()
      await userEvent.type(searchBox(), 'hand')
      arrive({ data: { items: sampleProducts, total: 3, page: 0, pageSize: 200 }, error: undefined })

      expect(await screen.findByText('Hand grinder')).toBeInTheDocument()
      expect(rowNames()).toEqual(['Hand grinder'])
      expect(screen.queryByText('Loading…')).toBeNull()
    })

    it('says so when the products cannot be reached', async () => {
      catalogGet.mockImplementation((path: string) =>
        path === '/api/categories' ? ok(categories) : Promise.reject(new TypeError('Failed to fetch')),
      )

      renderPage()

      expect(await screen.findByText('Could not load products.')).toBeInTheDocument()
      expect(searchBox()).toBeInTheDocument()
    })

    it('still lists products when the categories cannot be loaded', async () => {
      catalogGet.mockImplementation((path: string, init?: { params?: { query?: object } }) =>
        path === '/api/categories'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : pagedProducts(sampleProducts)(init?.params?.query ?? {}),
      )

      renderPage()

      expect(await screen.findByText('Espresso beans 1kg')).toBeInTheDocument()
      expect(screen.getAllByTestId('product-row')).toHaveLength(3)
    })
  })

  describe('the whole catalog (C-6)', () => {
    it('loads every page and finds a product past the first', async () => {
      serve(manyProducts(450))
      renderPage()
      await screen.findByText('Product 1')

      expect(productCalls().map(([, init]) => init.params.query)).toEqual([
        { page: 0, pageSize: 200 },
        { page: 1, pageSize: 200 },
        { page: 2, pageSize: 200 },
      ])
      await userEvent.type(searchBox(), 'product 450')
      expect(rowNames()).toEqual(['Product 450'])
    })

    it('stops at the cap and says how much is searched', async () => {
      serve(manyProducts(2000), 5000)
      renderPage()

      expect(await screen.findByText('Only the first 2,000 of 5,000 products are searched.')).toBeInTheDocument()
      const pages = productCalls().map(([, init]) => init.params.query.page)
      expect(pages).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    })
  })

  describe('the count (C-7)', () => {
    it('reads out how many match in a live region', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')
      const status = screen.getByRole('status')

      expect(status).toHaveAttribute('aria-live', 'polite')
      expect(status).toHaveTextContent('3 products')
      await userEvent.type(searchBox(), 'grinder')
      expect(status).toHaveTextContent('1 of 3 products')
    })
  })

  describe('the category filter (C-8)', () => {
    it('combines with the text, without loading again', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await userEvent.selectOptions(screen.getByLabelText('Category'), 'Coffee')
      expect(rowNames()).toEqual(['Espresso beans 1kg', 'Free sample'])
      await userEvent.type(searchBox(), 'free')
      expect(rowNames()).toEqual(['Free sample'])
      await userEvent.selectOptions(screen.getByLabelText('Category'), 'Grinders')
      expect(rowNames()).toEqual([])
      expect(screen.getByRole('status')).toHaveTextContent('No products match “free”.')

      expect(productCalls()).toHaveLength(1)
    })
  })
})
