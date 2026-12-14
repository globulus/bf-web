import { describe, expect, it } from 'vitest'
import { indexProducts, matchProducts, normalize, searchIndex, type SearchableProduct } from './productSearch'

const categories = new Map([
  [1, 'Coffee'],
  [2, 'Grinders'],
  [3, 'Brewing'],
  [4, 'Accessories'],
])

// The dev-env seed's active products (seed/catalog.sql), so the words the
// tester types on the running stack are checked here too.
const seed: SearchableProduct[] = [
  { sku: 'BEAN-ESP-1KG', name: 'Espresso beans 1kg', description: 'Dark roast, chocolate and hazelnut.', categoryId: 1 },
  { sku: 'BEAN-FLT-250', name: 'Filter beans 250g', description: 'Light roast from Ethiopia. Floral.', categoryId: 1 },
  { sku: 'BEAN-DEC-500', name: 'Decaf beans 500g', description: 'Swiss water process.', categoryId: 1 },
  { sku: 'GR-HAND-01', name: 'Hand grinder', description: 'Steel burrs, 35 g hopper.', categoryId: 2 },
  { sku: 'GR-ELEC-02', name: 'Electric grinder', description: '40 mm flat burrs, 30 settings.', categoryId: 2 },
  { sku: 'BRW-V60-02', name: 'Pour-over dripper', description: 'Ceramic, size 02.', categoryId: 3 },
  { sku: 'BRW-PRESS-8', name: 'French press 8 cup', description: 'Borosilicate glass.', categoryId: 3 },
  { sku: 'ACC-JUG-350', name: 'Milk jug', description: 'Stainless steel, 350 ml.', categoryId: 4 },
  { sku: 'ACC-TAMP-58', name: 'Tamper 58mm', categoryId: 4 },
  { sku: 'ACC-SCALE-1', name: 'Coffee scale', description: 'With timer. 0.1 g resolution.', categoryId: 4 },
  { sku: 'BRW-FILT-100', name: 'Paper filters (100)', description: 'For the pour-over dripper.', categoryId: 3 },
]

const names = (products: SearchableProduct[]) => products.map((p) => p.name)
const find = (text: string, products = seed) => names(matchProducts(products, categories, text))

describe('normalize', () => {
  it('folds case and accents, đ included', () => {
    expect(normalize('ĆEVAPI Đuveč Šljiva Žganci éspresso')).toBe('cevapi duvec sljiva zganci espresso')
  })
})

describe('matchProducts', () => {
  const madeUp: SearchableProduct[] = [
    { sku: 'X-1', name: 'Alpha', description: 'Good for cold brew.', categoryId: 1 },
    { sku: 'ZETA-77', name: 'Beta', categoryId: 1 },
    { sku: 'X-3', name: 'Gamma', categoryId: 3 },
    { sku: 'X-4', name: 'Delta kettle', categoryId: 1 },
  ]

  it('finds a word that is only in the description', () => {
    expect(find('cold', madeUp)).toEqual(['Alpha'])
  })

  it('finds a word that is only in the category name', () => {
    expect(find('brewing', madeUp)).toEqual(['Gamma'])
  })

  it('finds a word that is only in the SKU', () => {
    expect(find('zeta', madeUp)).toEqual(['Beta'])
  })

  it('finds a word that is only in the name', () => {
    expect(find('kettle', madeUp)).toEqual(['Delta kettle'])
  })

  it('needs every word to match, in any field', () => {
    expect(find('pour dripper')).toEqual(['Pour-over dripper', 'Paper filters (100)'])
    expect(find('pour glass')).toEqual([])
  })

  it.each([
    ['brewing', ['French press 8 cup', 'Paper filters (100)', 'Pour-over dripper']],
    ['burr', ['Electric grinder', 'Hand grinder']],
    ['timer', ['Coffee scale']],
    ['ethiopia', ['Filter beans 250g']],
    ['dripper', ['Pour-over dripper', 'Paper filters (100)']],
    ['grinder', ['Electric grinder', 'Hand grinder']],
  ])('finds the seed products for "%s"', (text, expected) => {
    expect(find(text)).toEqual(expected)
  })

  it('ranks name start, name word, name inside, SKU, category, description', () => {
    const products: SearchableProduct[] = [
      { sku: 'S-1', name: 'Zulu', description: 'has tea in it', categoryId: 1 },
      { sku: 'S-2', name: 'Yankee', categoryId: 5 },
      { sku: 'TEA-1', name: 'Xray', categoryId: 1 },
      { sku: 'S-4', name: 'Whisksteady', categoryId: 1 },
      { sku: 'S-5', name: 'Victor tea', categoryId: 1 },
      { sku: 'S-6', name: 'Tea uniform', categoryId: 1 },
      { sku: 'S-7', name: 'Tea alpha', categoryId: 1 },
    ]
    const cats = new Map([
      [1, 'Other'],
      [5, 'Teapots'],
    ])

    expect(names(matchProducts(products, cats, 'tea'))).toEqual([
      'Tea alpha',
      'Tea uniform',
      'Victor tea',
      'Whisksteady',
      'Xray',
      'Yankee',
      'Zulu',
    ])
  })

  it('ignores case and accents in what is typed', () => {
    for (const text of ['ESPRESSO', 'éspresso', 'Espresso']) {
      expect(find(text)).toEqual(['Espresso beans 1kg'])
    }
  })

  it('finds accented names typed without accents, and the other way round', () => {
    const products: SearchableProduct[] = [
      { sku: 'H-1', name: 'Ćevapi začin' },
      { sku: 'H-2', name: 'Đuveč' },
      { sku: 'H-3', name: 'Sir s vrhnjem', description: 'Za štrukle' },
      { sku: 'H-4', name: 'Kava' },
    ]

    expect(find('cevapi zacin', products)).toEqual(['Ćevapi začin'])
    expect(find('duvec', products)).toEqual(['Đuveč'])
    expect(find('strukle', products)).toEqual(['Sir s vrhnjem'])
    expect(find('káva', products)).toEqual(['Kava'])
    expect(find('ĐUVEČ', products)).toEqual(['Đuveč'])
  })

  it('takes % and _ literally', () => {
    expect(find('%')).toEqual([])
    expect(find('_')).toEqual([])
    expect(find('100%', [{ name: '100% arabica' }, { name: 'Robusta' }])).toEqual(['100% arabica'])
  })

  it('keeps every product, in its order, for blank text', () => {
    expect(find('   ')).toEqual(names(seed))
    expect(find('')).toEqual(names(seed))
  })

  it('filters 5,000 products in well under 50 ms', () => {
    const many: SearchableProduct[] = Array.from({ length: 5000 }, (_, i) => ({
      sku: `SKU-${i}`,
      name: `Product ${i} ${['grinder', 'kettle', 'beans', 'scale'][i % 4]}`,
      description: `Made-up description number ${i}, for brewing and storage. `.repeat(3),
      categoryId: (i % 4) + 1,
    }))
    const index = indexProducts(many, categories)
    const timings: number[] = []

    for (let run = 0; run < 20; run++) {
      const start = performance.now()
      searchIndex(index, ['g', 'gr', 'gri', 'grin', 'brew', 'stor sca'][run % 6])
      timings.push(performance.now() - start)
    }

    timings.sort((a, b) => a - b)
    expect(timings[10]).toBeLessThan(50)
  })
})
