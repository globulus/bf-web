// Brew sums: pure functions, no I/O.
//
// The ratios, the absorption, the espresso recipe and the input limits are
// DEC-0024's defaults, pending Q-0008: change them here, in RECIPES only.

export type Method = 'pourOver' | 'frenchPress' | 'espresso'

export const METHODS: readonly Method[] = ['pourOver', 'frenchPress', 'espresso']

type FilterRecipe = {
  kind: 'filter'
  /** Water poured per gram of coffee (water : coffee). */
  ratio: number
  /** Grams of water the grounds keep per gram of coffee. */
  absorption: number
  /** Drink volume in ml (1 ml of water taken as 1 g). */
  min: number
  max: number
}

type ShotRecipe = {
  kind: 'shots'
  /** Grams of coffee per shot. */
  doseG: number
  /** Grams of espresso in the cup per shot. */
  yieldG: number
  /** Number of shots. */
  min: number
  max: number
}

export type Recipe = FilterRecipe | ShotRecipe

export const RECIPES: Record<Method, Recipe> = {
  pourOver: { kind: 'filter', ratio: 16, absorption: 2, min: 50, max: 1500 },
  frenchPress: { kind: 'filter', ratio: 14, absorption: 2, min: 50, max: 1500 },
  espresso: { kind: 'shots', doseG: 18, yieldG: 36, min: 1, max: 4 },
}

export type RefusalReason = 'empty' | 'notANumber' | 'notWhole' | 'tooSmall' | 'tooLarge'

export type BrewResult =
  | { ok: true; method: 'pourOver' | 'frenchPress'; coffeeG: number; waterG: number }
  | { ok: true; method: 'espresso'; coffeeG: number; yieldG: number }
  | { ok: false; reason: RefusalReason; min: number; max: number }

// Latin digits only (no `u` flag); a leading sign and a trailing point are
// accepted (DEC-0026). Exponents, hex, commas, Infinity and NaN are not.
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)$/

/**
 * Turns a method and an amount (ml of drink, or shots for espresso)
 * into grams of coffee and water to pour (or espresso yield).
 * Never throws for bad input: it returns `{ ok: false, reason }`.
 * Checks in DEC-0026's order: empty, not a number, too small, too large,
 * not whole.
 */
export function calculate(method: Method, amount: string | number): BrewResult {
  const recipe = RECIPES[method]
  const refuse = (reason: RefusalReason): BrewResult => ({
    ok: false,
    reason,
    min: recipe.min,
    max: recipe.max,
  })

  const text = String(amount).trim()
  if (text === '') return refuse('empty')
  if (!NUMBER_PATTERN.test(text)) return refuse('notANumber')
  const value = Number(text)
  if (!Number.isFinite(value)) return refuse('notANumber')
  if (value < recipe.min) return refuse('tooSmall')
  if (value > recipe.max) return refuse('tooLarge')
  if (!Number.isInteger(value)) return refuse('notWhole')

  if (recipe.kind === 'shots') {
    return {
      ok: true,
      method: 'espresso',
      coffeeG: Math.round(value * recipe.doseG),
      yieldG: Math.round(value * recipe.yieldG),
    }
  }

  // The grounds keep water, so the drink is less than the water poured:
  //   drink = water - dose * absorption, water = dose * ratio
  //   => dose = drink / (ratio - absorption)
  // Round only at the end (DEC-0024).
  const dose = value / (recipe.ratio - recipe.absorption)
  const water = dose * recipe.ratio
  return {
    ok: true,
    method: method as 'pourOver' | 'frenchPress',
    coffeeG: Math.round(dose),
    waterG: Math.round(water),
  }
}
