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

  it('ranks several words by the worst word, then by the sum of places', () => {
    const products: SearchableProduct[] = [
      { sku: 'S-1', name: 'Mug', description: 'a tea cup', categoryId: 1 },
      { sku: 'CUP-1', name: 'Tea', categoryId: 1 },
      { sku: 'S-3', name: 'Hot teacup', categoryId: 1 },
      { sku: 'S-4', name: 'Teacup', categoryId: 1 },
      { sku: 'S-5', name: 'Tea cup', categoryId: 1 },
      { sku: 'S-6', name: 'Cupboard tea', categoryId: 1 },
    ]

    // worst/sum: Cupboard tea 1/1, Tea cup 1/1, Teacup 2/2, Hot teacup 2/3,
    // Tea 3/3, Mug 5/10.
    expect(find('tea cup', products)).toEqual(['Cupboard tea', 'Tea cup', 'Teacup', 'Hot teacup', 'Tea', 'Mug'])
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

// FR-0004's Examples, row by row. Category ids as there: 1 Coffee, 2 Grinders,
// 3 Brewing, 4 Accessories.
describe('FR-0004 examples', () => {
  // First table, AC-2: the seven active products. The inactive "Hand grinder
  // (old model)" never reaches the page (the API leaves it out by default).
  const firstTable: SearchableProduct[] = [
    { name: 'Hand grinder', sku: 'GR-HAND-01', categoryId: 2, description: 'Steel burrs, 35 g hopper.' },
    { name: 'Electric grinder', sku: 'GR-ELEC-02', categoryId: 2, description: '40 mm flat burrs, 30 settings.' },
    { name: 'Pour-over dripper', sku: 'BRW-V60-02', categoryId: 3, description: 'Ceramic, size 02.' },
    { name: 'Paper filters (100)', sku: 'BRW-FILT-100', categoryId: 3, description: 'For the pour-over dripper.' },
    { name: 'French press 8 cup', sku: 'BRW-PRESS-8', categoryId: 3, description: 'Borosilicate glass.' },
    { name: 'Coffee scale', sku: 'ACC-SCALE-1', categoryId: 4, description: 'With timer. 0.1 g resolution.' },
    { name: 'Filter beans 250g', sku: 'BEAN-FLT-250', categoryId: 1, description: 'Light roast from Ethiopia. Floral.' },
  ]

  it.each([
    ['brewing', ['French press 8 cup', 'Paper filters (100)', 'Pour-over dripper']],
    ['burr', ['Electric grinder', 'Hand grinder']],
    ['timer', ['Coffee scale']],
    ['ethiopia', ['Filter beans 250g']],
    ['v60', ['Pour-over dripper']],
    ['dripper', ['Pour-over dripper', 'Paper filters (100)']],
    ['grinder', ['Electric grinder', 'Hand grinder']],
    ['pour dripper', ['Pour-over dripper', 'Paper filters (100)']],
    ['pour glass', []],
  ])('AC-2: "%s" shows %j', (text, expected) => {
    expect(find(text, firstTable)).toEqual(expected)
  })

  const espresso: SearchableProduct = { name: 'Espresso beans 1kg' }
  const croatian: SearchableProduct[] = [
    { name: 'Ćevapi začin' },
    { name: 'Đuveč' },
    { name: 'Sir s vrhnjem', description: 'Za štrukle' },
    { name: 'Kava' },
  ]
  const robusta: SearchableProduct = { name: 'Robusta' }

  it.each([
    [[espresso], 'ESPRESSO', ['Espresso beans 1kg']],
    [[espresso], 'éspresso', ['Espresso beans 1kg']],
    [[espresso], 'Espresso', ['Espresso beans 1kg']],
    [croatian, 'cevapi zacin', ['Ćevapi začin']],
    [croatian, 'duvec', ['Đuveč']],
    [croatian, 'ĐUVEČ', ['Đuveč']],
    [croatian, 'strukle', ['Sir s vrhnjem']],
    [croatian, 'káva', ['Kava']],
    [[{ name: '100% arabica' }, robusta], '100%', ['100% arabica']],
    [[espresso, robusta], '%', []],
    [[espresso, robusta], '_', []],
  ])('AC-3: %j, "%s" shows %j', (products, text, expected) => {
    expect(find(text, products)).toEqual(expected)
  })

  // Third table, AC-4: listed out of order, so the ranking has to put them in
  // place. Category 1 is "Other" here, 5 "Teapots".
  const thirdTable: SearchableProduct[] = [
    { name: 'Zulu', sku: 'S-1', categoryId: 1, description: 'has tea in it' },
    { name: 'Yankee', sku: 'S-2', categoryId: 5 },
    { name: 'Xray', sku: 'TEA-1', categoryId: 1 },
    { name: 'Whisksteady', sku: 'S-4', categoryId: 1 },
    { name: 'Victor tea', sku: 'S-5', categoryId: 1 },
    { name: 'Tea uniform', sku: 'S-6', categoryId: 1 },
    { name: 'Tea alpha', sku: 'S-7', categoryId: 1 },
  ]
  const thirdCategories = new Map([
    [1, 'Other'],
    [5, 'Teapots'],
  ])
  const teaOrder = names(matchProducts(thirdTable, thirdCategories, 'tea'))

  it.each([
    ['Tea alpha', 1],
    ['Tea uniform', 2],
    ['Victor tea', 3],
    ['Whisksteady', 4],
    ['Xray', 5],
    ['Yankee', 6],
    ['Zulu', 7],
  ])('AC-4: "tea" puts %s at position %i', (name, position) => {
    expect(teaOrder).toHaveLength(7)
    expect(teaOrder[position - 1]).toBe(name)
  })
})
