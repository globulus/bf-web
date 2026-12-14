import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  { id: 3, name: 'Brewing', slug: 'brewing' },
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
const status = () => screen.getByRole('status')
/** Lets the count line catch up: it follows the text 500 ms after the last change. */
const settle = () => act(() => vi.advanceTimersByTimeAsync(500))

describe('ProductListPage', () => {
  let user: UserEvent

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    resetApiMocks()
    serve(sampleProducts)
  })

  afterEach(() => {
    vi.useRealTimers()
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

    await user.type(screen.getByPlaceholderText("Name, SKU or what it's for"), 'grinder')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(catalogGet).toHaveBeenCalledWith('/api/products', { params: { query: { page: 0, pageSize: 200 } } })
    expect(rowNames()).toEqual(['Hand grinder'])
  })

  it('leaves activeOnly at its default, so inactive products never arrive', async () => {
    renderPage()
    await screen.findByText('Espresso beans 1kg')

    for (const [, init] of productCalls()) {
      expect(init.params.query).not.toHaveProperty('activeOnly')
    }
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

      await user.type(searchBox(), 'burrs')
      expect(rowNames()).toEqual(['Hand grinder'])

      await user.clear(searchBox())
      await user.type(searchBox(), 'coffee')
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

      await user.type(searchBox(), 'g')
      expect(rowNames()).toEqual(['Green tea', 'Hand grinder', 'Mug'])
      await user.type(searchBox(), 'r')
      expect(rowNames()).toEqual(['Green tea', 'Hand grinder'])
      await user.type(searchBox(), 'i')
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

      await user.type(searchBox(), 'dripper')

      expect(rowNames()).toEqual(['Pour-over dripper', 'Paper filters'])
    })

    it('changes nothing on Search or Enter, sends no request, and closes the keyboard', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')
      await user.type(searchBox(), 'grinder')
      const calls = catalogGet.mock.calls.length

      await user.click(searchBox())
      await user.keyboard('{Enter}')
      expect(searchBox()).not.toHaveFocus()
      expect(rowNames()).toEqual(['Hand grinder'])

      await user.click(searchBox())
      await user.click(screen.getByRole('button', { name: 'Search' }))
      expect(searchBox()).not.toHaveFocus()
      expect(rowNames()).toEqual(['Hand grinder'])

      expect(catalogGet.mock.calls.length).toBe(calls)
      expect(searchBox()).toHaveValue('grinder')
    })

    it("shows everything again when the field's clear button empties it", async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')
      await user.type(searchBox(), 'grinder')
      expect(rowNames()).toEqual(['Hand grinder'])

      fireEvent.change(searchBox(), { target: { value: '' } })

      expect(screen.getAllByTestId('product-row')).toHaveLength(3)
    })
  })

  describe('empty, wrong and slow cases (C-4)', () => {
    it.each(['xyz', '%', '_'])('shows no rows and says so for "%s", keeping the text', async (text) => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await user.type(searchBox(), text)
      await settle()

      expect(screen.queryAllByTestId('product-row')).toHaveLength(0)
      expect(status()).toHaveTextContent(`No product matches “${text}”.`)
      expect(searchBox()).toHaveValue(text)
    })

    it('names the trimmed text and keeps what was typed', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await user.type(searchBox(), '  xyz ')
      await settle()

      expect(status()).toHaveTextContent(/^No product matches “xyz”\.$/)
      expect(searchBox()).toHaveValue('  xyz ')
    })

    it('says so when the catalog is empty', async () => {
      serve([])
      renderPage()

      await settle()

      expect(status()).toHaveTextContent('No products found.')
      expect(screen.queryByText('Loading…')).toBeNull()
    })

    it('shows everything again for spaces only, and after Escape', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await user.type(searchBox(), '   ')
      expect(screen.getAllByTestId('product-row')).toHaveLength(3)

      await user.type(searchBox(), 'xyz')
      expect(screen.queryAllByTestId('product-row')).toHaveLength(0)
      await user.type(searchBox(), '{Escape}')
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
      await user.type(searchBox(), 'hand')
      arrive({ data: { items: sampleProducts, total: 3, page: 0, pageSize: 200 }, error: undefined })

      expect(await screen.findByText('Hand grinder')).toBeInTheDocument()
      expect(rowNames()).toEqual(['Hand grinder'])
      expect(screen.queryByText('Loading…')).toBeNull()
      await settle()
      expect(status()).toHaveTextContent('1 of 3 products')
    })

    it('says so when the products cannot be reached', async () => {
      catalogGet.mockImplementation((path: string) =>
        path === '/api/categories' ? ok(categories) : Promise.reject(new TypeError('Failed to fetch')),
      )

      renderPage()

      expect(await screen.findByText('Could not load products.')).toBeInTheDocument()
      expect(searchBox()).toBeInTheDocument()
    })

    it('still lists products when the categories cannot be reached, and says category names are not searched', async () => {
      catalogGet.mockImplementation((path: string, init?: { params?: { query?: object } }) =>
        path === '/api/categories'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : pagedProducts(sampleProducts)(init?.params?.query ?? {}),
      )

      renderPage()

      expect(await screen.findByText('Espresso beans 1kg')).toBeInTheDocument()
      expect(screen.getAllByTestId('product-row')).toHaveLength(3)
      expect(await screen.findByText("Category names can't be searched right now.")).toBeInTheDocument()
    })

    it('says category names are not searched when categories are answered with an error, and still searches the rest', async () => {
      catalogGet.mockImplementation((path: string, init?: { params?: { query?: object } }) =>
        path === '/api/categories'
          ? fail(500, { error: 'internal', message: 'Database unavailable' })
          : pagedProducts(sampleProducts)(init?.params?.query ?? {}),
      )
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      expect(await screen.findByText("Category names can't be searched right now.")).toBeInTheDocument()
      expect(within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent)).toEqual([
        'All',
      ])

      await user.type(searchBox(), 'burr')
      expect(rowNames()).toEqual(['Hand grinder'])

      await user.clear(searchBox())
      await user.type(searchBox(), 'grinders')
      expect(rowNames()).toEqual([])
      expect(screen.getByText("Category names can't be searched right now.")).toBeInTheDocument()
    })

    it('shows no category notice when the categories load', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      expect(screen.queryByText("Category names can't be searched right now.")).toBeNull()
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
      await user.type(searchBox(), 'product 450')
      expect(rowNames()).toEqual(['Product 450'])
    })

    it('stops at the cap and says how much is searched', async () => {
      serve(manyProducts(2000), 5000)
      renderPage()

      expect(await screen.findByText('Only the first 2,000 of 5,000 products are searched.')).toBeInTheDocument()
      const pages = productCalls().map(([, init]) => init.params.query.page)
      expect(pages).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
      expect(status()).toHaveTextContent('2,000 products')
    })

    it('shows no cap notice when the whole catalog is loaded', async () => {
      serve(manyProducts(450))
      renderPage()
      await screen.findByText('Product 1')

      expect(screen.queryByText(/are searched\./)).toBeNull()
    })

    it('lists a product the API repeats once', async () => {
      const products = manyProducts(200)
      serve([...products, { ...products[199] }])
      const consoleError = vi.spyOn(console, 'error')
      renderPage()
      await screen.findByText('Product 1')

      expect(rowNames().filter((name) => name === 'Product 200')).toHaveLength(1)
      expect(screen.getAllByTestId('product-row')).toHaveLength(200)
      expect(consoleError).not.toHaveBeenCalled()
    })
  })

  describe('the count (C-7)', () => {
    it('reads out how many match in a live region', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      expect(status()).toHaveAttribute('aria-live', 'polite')
      expect(status()).toHaveTextContent('3 products')
      await user.type(searchBox(), 'grinder')
      await settle()
      expect(status()).toHaveTextContent('1 of 3 products')
    })

    it('says "1 product" for one', async () => {
      serve([sampleProducts[0]])
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      expect(status()).toHaveTextContent(/^1 product$/)
    })

    it('writes numbers with a thousands separator', async () => {
      serve(manyProducts(1250))
      renderPage()
      await screen.findByText('Product 1')

      expect(status()).toHaveTextContent(/^1,250 products$/)
      await user.type(searchBox(), 'product 1')
      await settle()
      expect(status()).toHaveTextContent(/^\d[\d,]* of 1,250 products$/)
    })

    it('changes once, 500 ms after the last of several keystrokes', async () => {
      const typist = userEvent.setup({ delay: 50, advanceTimers: vi.advanceTimersByTime })
      renderPage()
      await screen.findByText('Espresso beans 1kg')
      const texts: string[] = []
      const observer = new MutationObserver(() => texts.push(status().textContent ?? ''))
      observer.observe(status(), { childList: true, characterData: true, subtree: true })

      await typist.type(searchBox(), 'grinder')
      expect(rowNames()).toEqual(['Hand grinder'])
      await act(() => vi.advanceTimersByTimeAsync(400))
      expect(status()).toHaveTextContent(/^3 products$/)
      expect(texts).toEqual([])

      await act(() => vi.advanceTimersByTimeAsync(100))
      expect(status()).toHaveTextContent(/^1 of 3 products$/)
      await act(() => vi.advanceTimersByTimeAsync(1000))
      observer.disconnect()
      expect(texts).toEqual(['1 of 3 products'])
    })
  })

  describe('the category filter (C-8)', () => {
    it('combines with the text, without loading again', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await user.selectOptions(screen.getByLabelText('Category'), 'Coffee')
      expect(rowNames()).toEqual(['Espresso beans 1kg', 'Free sample'])
      expect(status()).toHaveTextContent(/^2 of 3 products$/)
      await user.type(searchBox(), 'free')
      expect(rowNames()).toEqual(['Free sample'])
      await user.selectOptions(screen.getByLabelText('Category'), 'Grinders')
      expect(rowNames()).toEqual([])
      await settle()
      expect(status()).toHaveTextContent('No product in “Grinders” matches “free”.')

      expect(productCalls()).toHaveLength(1)
    })

    it('says so when the picked category holds nothing', async () => {
      renderPage()
      await screen.findByText('Espresso beans 1kg')

      await user.selectOptions(screen.getByLabelText('Category'), 'Brewing')

      expect(rowNames()).toEqual([])
      expect(status()).toHaveTextContent(/^No product in “Brewing”\.$/)
    })
  })
})
