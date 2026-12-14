import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrewCalculator } from './BrewCalculator'

function setup() {
  const user = userEvent.setup()
  render(<BrewCalculator />)
  const result = () => screen.getByTestId('brew-result').textContent ?? ''
  const field = () => screen.getByRole('textbox')
  const lines = () => screen.queryAllByRole('listitem').map((li) => li.textContent)
  async function typeAmount(text: string) {
    const input = field()
    await user.clear(input)
    if (text !== '') await user.type(input, text)
  }
  return { user, result, field, lines, typeAmount }
}

const POUR_OVER_LABEL = 'How much do you want to drink? (ml)'
const SHOTS_LABEL = 'How many shots? (1–4)'

describe('C-5: a home brewer can follow the result', () => {
  it('pour-over 250 ml shows 18 g coffee and 286 g water, each labelled', async () => {
    const { user, result, typeAmount } = setup()
    await user.click(screen.getByLabelText('Pour-over'))
    await typeAmount('250')
    expect(result()).toContain('Coffee: 18 g')
    expect(result()).toContain('Water to pour: 286 g (286 ml)')
    expect(result()).not.toMatch(/\d\.\d/)
  })

  it('French press 500 ml shows 42 g coffee and 583 g water', async () => {
    const { user, result, typeAmount } = setup()
    await user.click(screen.getByLabelText('French press'))
    await typeAmount('500')
    expect(result()).toContain('Coffee: 42 g')
    expect(result()).toContain('Water to pour: 583 g')
  })
})

describe('FR-0007.AC-1: the starting state', () => {
  it('starts on pour-over 250 ml with its result', () => {
    const { field, result } = setup()

    expect(screen.getByRole('radio', { name: 'Pour-over' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'French press' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Espresso' })).not.toBeChecked()
    expect(screen.getByLabelText(POUR_OVER_LABEL)).toBe(field())
    expect(field()).toHaveValue('250')
    expect(result()).toContain('Coffee: 18 g')
    expect(result()).toContain('Water to pour: 286 g (286 ml)')
  })
})

describe('FR-0007.AC-5: each number has its label and its hint', () => {
  it('pour-over 250 ml', () => {
    const { lines } = setup()

    expect(lines()).toEqual([
      'Coffee: 18 g — Weigh the ground coffee.',
      'Water to pour: 286 g (286 ml) — The grounds keep some water, so you pour a little more than you drink.',
    ])
  })

  it('French press 500 ml', async () => {
    const { user, lines } = setup()

    await user.click(screen.getByLabelText('French press'))

    expect(lines()).toEqual([
      'Coffee: 42 g — Weigh the ground coffee.',
      'Water to pour: 583 g (583 ml) — The grounds keep some water, so you pour a little more than you drink.',
    ])
  })

  it('espresso 2 shots', async () => {
    const { user, lines } = setup()

    await user.click(screen.getByLabelText('Espresso'))

    expect(lines()).toEqual([
      'Coffee: 36 g — Weigh the ground coffee.',
      'In the cup: 72 g of espresso — Stop the shot when the cup weighs this much.',
    ])
  })

  it('shows no ratio and no note that the values are assumed', async () => {
    const { user } = setup()

    for (const method of ['Pour-over', 'French press', 'Espresso']) {
      await user.click(screen.getByLabelText(method))
      expect(document.body.textContent).not.toMatch(/assumed|Prototype|1:16|1:14/i)
    }
  })
})

describe('C-2: espresso asks for shots and hides water to pour', () => {
  it('switches the input label to shots and shows dose and yield for 2 shots', async () => {
    const { user, result, typeAmount } = setup()
    expect(screen.queryByLabelText(/\(ml\)/)).not.toBeNull()
    await user.click(screen.getByLabelText('Espresso'))
    expect(screen.queryByLabelText(/How many shots/)).not.toBeNull()
    expect(screen.queryByLabelText(/\(ml\)/)).toBeNull()
    await typeAmount('2')
    expect(result()).toContain('Coffee: 36 g')
    expect(result()).toContain('In the cup: 72 g of espresso')
    expect(result()).not.toMatch(/water/i)
  })
})

describe('FR-0007.AC-3: espresso by shots', () => {
  it('puts 2 in the shots field, shows no water line, and French press again puts 500', async () => {
    const { user, field, result } = setup()

    await user.click(screen.getByLabelText('Espresso'))

    expect(screen.getByLabelText(SHOTS_LABEL)).toBe(field())
    expect(field()).toHaveValue('2')
    expect(result()).not.toContain('Water to pour')

    await user.click(screen.getByLabelText('French press'))

    expect(screen.getByLabelText(POUR_OVER_LABEL)).toBe(field())
    expect(field()).toHaveValue('500')
    expect(result()).toContain('Coffee: 42 g')
    expect(result()).toContain('Water to pour: 583 g (583 ml)')
  })

  const rows: Array<[string, string, string]> = [
    ['1', 'Coffee: 18 g', 'In the cup: 36 g of espresso'],
    ['2', 'Coffee: 36 g', 'In the cup: 72 g of espresso'],
    ['3', 'Coffee: 54 g', 'In the cup: 108 g of espresso'],
    ['4', 'Coffee: 72 g', 'In the cup: 144 g of espresso'],
  ]
  for (const [typed, coffee, cup] of rows) {
    it(`espresso ${typed} shots shows ${coffee} and ${cup}`, async () => {
      const { user, result, typeAmount } = setup()

      await user.click(screen.getByLabelText('Espresso'))
      await typeAmount(typed)

      expect(result()).toContain(coffee)
      expect(result()).toContain(cup)
      expect(result()).not.toContain('Water to pour')
    })
  }
})

describe('C-3: bad input shows a message and no numbers', () => {
  const cases: Array<[string, RegExp]> = [
    ['0', /at least 50 ml/],
    ['-5', /at least 50 ml/],
    ['abc', /digits only/],
    ['', /Type an amount/],
    ['5000', /at most 1500 ml/],
    ['250.5', /whole number/],
  ]
  for (const [input, message] of cases) {
    it(`pour-over ${JSON.stringify(input)} shows a message`, async () => {
      const { result, typeAmount } = setup()
      await typeAmount(input)
      expect(result()).toMatch(message)
      expect(result()).not.toMatch(/Coffee|Water|NaN|Infinity/)
    })
  }

  it('espresso 5 shots shows a message', async () => {
    const { user, result, typeAmount } = setup()
    await user.click(screen.getByLabelText('Espresso'))
    await typeAmount('5')
    expect(result()).toContain('Type at most 4 shots.')
    expect(result()).not.toMatch(/Coffee|NaN/)
  })

  it('espresso 0 shots says at least 1 shot', async () => {
    const { user, result, typeAmount } = setup()
    await user.click(screen.getByLabelText('Espresso'))
    await typeAmount('0')
    expect(result()).toContain('Type at least 1 shot.')
  })

  it('pasted text shows a message', async () => {
    const { user, result } = setup()
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.click(input)
    await user.paste('two hundred ml')
    expect(result()).toMatch(/digits only/)
    expect(result()).not.toMatch(/Coffee|NaN/)
  })
})

describe('FR-0007.AC-4: bad input gets a message, never a wrong number', () => {
  // The pour-over rows of the third table; the French press gives the same messages.
  const filterRows: Array<[string, string]> = [
    ['', 'Type an amount.'],
    ['   ', 'Type an amount.'],
    ['abc', 'Type a number, digits only.'],
    ['12abc', 'Type a number, digits only.'],
    ['1e3', 'Type a number, digits only.'],
    ['0x10', 'Type a number, digits only.'],
    ['1,5', 'Type a number, digits only.'],
    ['Infinity', 'Type a number, digits only.'],
    ['NaN', 'Type a number, digits only.'],
    ['٣٠٠', 'Type a number, digits only.'],
    ['Two big mugs, please (about 600 ml)', 'Type a number, digits only.'],
    ['0', 'Type at least 50 ml.'],
    ['-5', 'Type at least 50 ml.'],
    ['49', 'Type at least 50 ml.'],
    ['1501', 'Type at most 1500 ml.'],
    ['5000', 'Type at most 1500 ml.'],
    ['123456789012345678901', 'Type at most 1500 ml.'],
    ['250.5', 'Type a whole number, without decimals.'],
  ]
  const espressoRows: Array<[string, string]> = [
    ['', 'Type an amount.'],
    ['two', 'Type a number, digits only.'],
    ['0', 'Type at least 1 shot.'],
    ['5', 'Type at most 4 shots.'],
    ['250.5', 'Type at most 4 shots.'],
    ['1.5', 'Type a whole number, without decimals.'],
  ]
  const cases: Array<[string, string, string, string]> = [
    ...filterRows.map(([typed, message]): [string, string, string, string] => ['Pour-over', typed, message, '400']),
    ...filterRows.map(([typed, message]): [string, string, string, string] => ['French press', typed, message, '400']),
    ...espressoRows.map(([typed, message]): [string, string, string, string] => ['Espresso', typed, message, '3']),
  ]

  for (const [method, typed, message, valid] of cases) {
    it(`${method} ${JSON.stringify(typed)} shows only "${message}", then ${valid} clears it`, async () => {
      const { user, field, result, typeAmount } = setup()

      await user.click(screen.getByLabelText(method))
      await typeAmount(typed)

      expect(result()).toBe(message)
      expect(screen.getByTestId('brew-refusal')).toHaveClass('error')
      expect(result()).not.toMatch(/Coffee|Water|In the cup|NaN|Infinity| g\b/)
      expect(field()).toHaveAttribute('aria-invalid', 'true')

      await typeAmount(valid)

      expect(result()).toContain('Coffee:')
      expect(screen.queryByTestId('brew-refusal')).toBeNull()
      expect(field()).toHaveAttribute('aria-invalid', 'false')
    })
  }

  it('a pasted sentence gets the same message as a typed one', async () => {
    const { user, field, result } = setup()

    await user.clear(field())
    await user.paste('Two big mugs, please (about 600 ml)')

    expect(field()).toHaveValue('Two big mugs, please (about 600 ml)')
    expect(result()).toBe('Type a number, digits only.')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('FR-0007.AC-6: no back end', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends no request while switching methods and typing', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const { user, typeAmount } = setup()

    await user.click(screen.getByLabelText('French press'))
    await typeAmount('400')
    await typeAmount('abc')
    await user.click(screen.getByLabelText('Espresso'))
    await typeAmount('3')
    await user.click(screen.getByLabelText('Pour-over'))

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('FR-0007.AC-7: keyboard and screen reader', () => {
  it('names the radio group, the field and the live region', () => {
    setup()

    const group = screen.getByRole('radiogroup', { name: 'Brewing method' })
    expect(group).toContainElement(screen.getByRole('radio', { name: 'Pour-over' }))
    const field = screen.getByRole('textbox', { name: POUR_OVER_LABEL })
    expect(field).toHaveAttribute('type', 'text')
    expect(field).toHaveAttribute('inputmode', 'numeric')
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toBe(screen.getByTestId('brew-result'))
  })

  it('changes the method with the arrow keys and reaches the field with Tab', async () => {
    const { user, field, result } = setup()

    await user.tab()
    expect(screen.getByRole('radio', { name: 'Pour-over' })).toHaveFocus()

    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('radio', { name: 'French press' })).toBeChecked()
    expect(field()).toHaveValue('500')

    await user.tab()
    expect(field()).toHaveFocus()

    await user.clear(field())
    await user.keyboard('350')

    expect(result()).toContain('Coffee: 29 g')
    expect(result()).toContain('Water to pour: 408 g (408 ml)')
  })
})
