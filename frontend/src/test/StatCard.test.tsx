import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StatCard } from '../components/StatCard'

describe('StatCard', () => {
  it('renders the label, value and meta line', () => {
    render(
      <StatCard variant="income" label="Income" value="EGP 5,000" meta="This month" />,
    )
    expect(screen.getByText('Income')).toBeInTheDocument()
    expect(screen.getByText('EGP 5,000')).toBeInTheDocument()
    expect(screen.getByText('This month')).toBeInTheDocument()
  })

  it('applies the variant class used for the accent stripe', () => {
    const { container } = render(<StatCard variant="expense" label="Expenses" value="0" />)
    expect(container.querySelector('.stat--expense')).not.toBeNull()
  })
})
