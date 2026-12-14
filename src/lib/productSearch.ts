// Matching for the product search. Pure functions, no React: the rules here
// (fields, folding, ranking) are meant to move to catalog-service unchanged
// once the catalog is too big to load into the page (SPK-0004, option A).

/** What the matcher needs of a product. Product from the API fits it. */
export interface SearchableProduct {
  name?: string
  sku?: string
  description?: string
  categoryId?: number
}

/**
 * Lower case, accents removed (č→c, é→e), đ→d. Unicode decomposition leaves
 * đ alone because it is a letter of its own, not d with a mark.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
}

/** The typed text as normalized words. Blank text gives none. */
export function searchWords(text: string): string[] {
  return normalize(text).split(/\s+/).filter(Boolean)
}

// Where a word matched, best first. A product ranks by its weakest word.
const Tier = {
  NameStart: 0,
  NameWordStart: 1,
  NameContains: 2,
  Sku: 3,
  Category: 4,
  Description: 5,
} as const

const NO_MATCH = 99

export interface IndexedProduct<P> {
  product: P
  name: string
  sku: string
  category: string
  description: string
}

/** Normalizes every product's text once, so typing only compares strings. */
export function indexProducts<P extends SearchableProduct>(
  products: readonly P[],
  categoryNames: ReadonlyMap<number, string>,
): IndexedProduct<P>[] {
  return products.map((product) => ({
    product,
    name: normalize(product.name ?? ''),
    sku: normalize(product.sku ?? ''),
    category: normalize(product.categoryId === undefined ? '' : (categoryNames.get(product.categoryId) ?? '')),
    description: normalize(product.description ?? ''),
  }))
}

const isWordChar = (c: string) => /[\p{L}\p{N}]/u.test(c)

function nameTier(name: string, word: string): number {
  let best = NO_MATCH
  for (let i = name.indexOf(word); i !== -1; i = name.indexOf(word, i + 1)) {
    if (i === 0) return Tier.NameStart
    best = Math.min(best, isWordChar(name[i - 1]) ? Tier.NameContains : Tier.NameWordStart)
  }
  return best
}

function wordTier(entry: IndexedProduct<unknown>, word: string): number {
  const inName = nameTier(entry.name, word)
  if (inName !== NO_MATCH) return inName
  if (entry.sku.includes(word)) return Tier.Sku
  if (entry.category.includes(word)) return Tier.Category
  if (entry.description.includes(word)) return Tier.Description
  return NO_MATCH
}

/**
 * The products where every typed word occurs in the name, SKU, category name
 * or description, best match first. Words are matched literally, so % and _
 * are plain characters. Blank text keeps every product in its given order.
 */
export function searchIndex<P extends SearchableProduct>(index: readonly IndexedProduct<P>[], text: string): P[] {
  const words = searchWords(text)
  if (words.length === 0) return index.map((entry) => entry.product)

  const hits: { entry: IndexedProduct<P>; worst: number; total: number }[] = []
  for (const entry of index) {
    let worst = 0
    let total = 0
    for (const word of words) {
      const tier = wordTier(entry, word)
      if (tier === NO_MATCH) {
        worst = NO_MATCH
        break
      }
      worst = Math.max(worst, tier)
      total += tier
    }
    if (worst !== NO_MATCH) hits.push({ entry, worst, total })
  }

  hits.sort((a, b) => a.worst - b.worst || a.total - b.total || compareNames(a.entry, b.entry))
  return hits.map((hit) => hit.entry.product)
}

function compareNames(a: IndexedProduct<unknown>, b: IndexedProduct<unknown>): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

/** indexProducts and searchIndex in one call, for a single search. */
export function matchProducts<P extends SearchableProduct>(
  products: readonly P[],
  categoryNames: ReadonlyMap<number, string>,
  text: string,
): P[] {
  return searchIndex(indexProducts(products, categoryNames), text)
}
