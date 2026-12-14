import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App', () => {
  it('links to the brew calculator from the header', () => {
    renderAt('/brew')

    const link = within(screen.getByRole('navigation')).getByRole('link', { name: 'Brew calculator' })
    expect(link).toHaveAttribute('href', '/brew')
  })

  it('opens the brew calculator at /brew, with its link marked active', () => {
    renderAt('/brew')

    expect(screen.getByRole('heading', { level: 1, name: 'Brew calculator' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Pour-over' })).toBeChecked()
    const result = screen.getByTestId('brew-result')
    expect(result).toHaveTextContent('Coffee: 18 g')
    expect(result).toHaveTextContent('Water to pour: 286 g (286 ml)')
    expect(screen.getByRole('link', { name: 'Brew calculator' })).toHaveClass('active')
  })
})
