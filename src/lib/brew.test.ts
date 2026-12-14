import { describe, expect, it } from 'vitest'
import { calculate, RECIPES, type Method, type RefusalReason } from './brew'

describe('C-1: dose and water for pour-over and French press', () => {
  it('pour-over, 250 ml -> 18 g coffee, 286 g water', () => {
    expect(calculate('pourOver', 250)).toEqual({
      ok: true,
      method: 'pourOver',
      coffeeG: 18,
      waterG: 286,
    })
  })

  it('French press, 500 ml -> 42 g coffee, 583 g water', () => {
    expect(calculate('frenchPress', 500)).toEqual({
      ok: true,
      method: 'frenchPress',
      coffeeG: 42,
      waterG: 583,
    })
  })

  it('accepts the amount as typed text', () => {
    expect(calculate('pourOver', ' 250 ')).toMatchObject({ ok: true, coffeeG: 18, waterG: 286 })
  })

  const filterMethods: Method[] = ['pourOver', 'frenchPress']
  for (const method of filterMethods) {
    it(`${method}: water poured minus what the grounds keep equals the drink (±1 g)`, () => {
      const recipe = RECIPES[method]
      if (recipe.kind !== 'filter') throw new Error('expected a filter recipe')
      for (let drink = recipe.min; drink <= recipe.max; drink += 1) {
        const result = calculate(method, drink)
        if (!result.ok || !('waterG' in result)) throw new Error(`refused ${drink}`)
        const inCup = result.waterG - result.coffeeG * recipe.absorption
        expect(Math.abs(inCup - drink)).toBeLessThanOrEqual(1)
        // Absorption is counted: the water poured is more than the drink.
        expect(result.waterG).toBeGreaterThan(drink)
      }
    })
  }
})

describe('FR-0007.AC-2: the first table of the Examples', () => {
  const rows: Array<[Method, string, number, number]> = [
    ['pourOver', '250', 18, 286],
    ['pourOver', '400', 29, 457],
    ['pourOver', '333', 24, 381],
    ['pourOver', '63', 5, 72],
    ['pourOver', '50', 4, 57],
    ['pourOver', '1500', 107, 1714],
    ['pourOver', '  450 ', 32, 514],
    ['pourOver', '+300', 21, 343],
    ['frenchPress', '500', 42, 583],
    ['frenchPress', '350', 29, 408],
    ['frenchPress', '54', 5, 63],
    ['frenchPress', '1500', 125, 1750],
  ]

  for (const [method, typed, coffeeG, waterG] of rows) {
    it(`${method} ${JSON.stringify(typed)} -> ${coffeeG} g coffee, ${waterG} g water`, () => {
      const result = calculate(method, typed)

      expect(result).toEqual({ ok: true, method, coffeeG, waterG })
      expect(waterG).toBeGreaterThan(Number(typed))
    })
  }

  it('reads a trailing point as a whole number (DEC-0026)', () => {
    expect(calculate('pourOver', '250.')).toEqual({ ok: true, method: 'pourOver', coffeeG: 18, waterG: 286 })
  })
})

describe('C-2: espresso by shots', () => {
  it('1 shot -> 18 g coffee, 36 g yield', () => {
    expect(calculate('espresso', 1)).toEqual({
      ok: true,
      method: 'espresso',
      coffeeG: 18,
      yieldG: 36,
    })
  })

  it('2 shots -> 36 g coffee, 72 g yield', () => {
    expect(calculate('espresso', 2)).toEqual({
      ok: true,
      method: 'espresso',
      coffeeG: 36,
      yieldG: 72,
    })
  })

  it('has no water to pour', () => {
    expect(calculate('espresso', 2)).not.toHaveProperty('waterG')
  })

  it('refuses 250 (millilitres are not shots)', () => {
    expect(calculate('espresso', 250)).toMatchObject({ ok: false, reason: 'tooLarge' })
  })
})

describe('FR-0007.AC-3: the second table of the Examples', () => {
  const rows: Array<[string, number, number]> = [
    ['1', 18, 36],
    ['2', 36, 72],
    ['3', 54, 108],
    ['4', 72, 144],
  ]

  for (const [typed, coffeeG, yieldG] of rows) {
    it(`espresso ${typed} shots -> ${coffeeG} g coffee, ${yieldG} g in the cup`, () => {
      expect(calculate('espresso', typed)).toEqual({ ok: true, method: 'espresso', coffeeG, yieldG })
    })
  }
})

describe('C-3: bad input gets a typed refusal, never NaN or a throw', () => {
  const cases: Array<[Method, string | number, string]> = [
    ['pourOver', 0, 'tooSmall'],
    ['pourOver', -5, 'tooSmall'],
    ['pourOver', '-5', 'tooSmall'],
    ['pourOver', '', 'empty'],
    ['pourOver', '   ', 'empty'],
    ['pourOver', 'abc', 'notANumber'],
    ['pourOver', '12abc', 'notANumber'],
    ['pourOver', '1e3', 'notANumber'],
    ['pourOver', NaN, 'notANumber'],
    ['pourOver', Infinity, 'notANumber'],
    ['pourOver', 5000, 'tooLarge'],
    ['pourOver', 49, 'tooSmall'],
    ['pourOver', 1501, 'tooLarge'],
    ['pourOver', '250.5', 'notWhole'],
    ['frenchPress', 0, 'tooSmall'],
    ['frenchPress', 'abc', 'notANumber'],
    ['frenchPress', 5000, 'tooLarge'],
    ['espresso', 0, 'tooSmall'],
    ['espresso', 5, 'tooLarge'],
    ['espresso', '1.5', 'notWhole'],
    ['espresso', '', 'empty'],
  ]

  for (const [method, input, reason] of cases) {
    it(`${method} ${JSON.stringify(String(input))} -> ${reason}`, () => {
      expect(() => calculate(method, input)).not.toThrow()
      expect(calculate(method, input)).toMatchObject({ ok: false, reason })
    })
  }

  it('accepts the limits themselves', () => {
    expect(calculate('pourOver', 50).ok).toBe(true)
    expect(calculate('pourOver', 1500).ok).toBe(true)
    expect(calculate('espresso', 1).ok).toBe(true)
    expect(calculate('espresso', 4).ok).toBe(true)
  })

  it('never returns NaN or Infinity for any accepted amount', () => {
    for (const method of ['pourOver', 'frenchPress', 'espresso'] as Method[]) {
      const { min, max } = RECIPES[method]
      for (let amount = min; amount <= max; amount += 1) {
        const result = calculate(method, amount)
        for (const value of Object.values(result)) {
          if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true)
        }
      }
    }
  })
})

describe('FR-0007.AC-4: the third table of the Examples, as reasons', () => {
  // The pour-over rows; the French press gives the same reasons for them.
  const filterRows: Array<[string, RefusalReason]> = [
    ['', 'empty'],
    ['   ', 'empty'],
    ['abc', 'notANumber'],
    ['12abc', 'notANumber'],
    ['1e3', 'notANumber'],
    ['0x10', 'notANumber'],
    ['1,5', 'notANumber'],
    ['Infinity', 'notANumber'],
    ['NaN', 'notANumber'],
    ['٣٠٠', 'notANumber'],
    ['Two big mugs, please (about 600 ml)', 'notANumber'],
    ['0', 'tooSmall'],
    ['-5', 'tooSmall'],
    ['49', 'tooSmall'],
    ['1501', 'tooLarge'],
    ['5000', 'tooLarge'],
    ['123456789012345678901', 'tooLarge'],
    ['250.5', 'notWhole'],
  ]
  const espressoRows: Array<[string, RefusalReason]> = [
    ['', 'empty'],
    ['two', 'notANumber'],
    ['0', 'tooSmall'],
    ['5', 'tooLarge'],
    ['250.5', 'tooLarge'],
    ['1.5', 'notWhole'],
  ]
  const cases: Array<[Method, string, RefusalReason]> = [
    ...filterRows.map(([typed, reason]): [Method, string, RefusalReason] => ['pourOver', typed, reason]),
    ...filterRows.map(([typed, reason]): [Method, string, RefusalReason] => ['frenchPress', typed, reason]),
    ...espressoRows.map(([typed, reason]): [Method, string, RefusalReason] => ['espresso', typed, reason]),
  ]

  for (const [method, typed, reason] of cases) {
    it(`${method} ${JSON.stringify(typed)} -> ${reason}`, () => {
      const { min, max } = RECIPES[method]

      expect(calculate(method, typed)).toEqual({ ok: false, reason, min, max })
    })
  }
})
