import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { BudgetProgress, progressTone, progressWidth } from '../components/BudgetProgress'
import type { BudgetStatusItem } from '../api/types'
import { I18nProvider } from '../i18n'

const baseItem: BudgetStatusItem = {
  budget_id: 'b1',
  category_id: 'c1',
  category_name: 'Food',
  color: '#16a34a',
  amount: 1000,
  spent: 400,
  remaining: 600,
  usage_percent: 40,
  is_over: false,
}

describe('budget progress helpers', () => {
  it('computes the bar width from spent over amount', () => {
    expect(progressWidth(baseItem)).toBe(40)
  })

  it('clamps the width at 100 percent', () => {
    expect(progressWidth({ ...baseItem, spent: 5000, usage_percent: 500 })).toBe(100)
  })

  it('marks over-budget items and near-limit warnings', () => {
    expect(progressTone({ ...baseItem, is_over: true })).toBe('over')
    expect(progressTone({ ...baseItem, usage_percent: 85 })).toBe('warning')
    expect(progressTone(baseItem)).toBe('ok')
  })
})

describe('BudgetProgress', () => {
  it('renders the category, the amounts and an accessible progress bar', () => {
    render(
      <I18nProvider initialLang="en">
        <BudgetProgress items={[baseItem]} currency="EGP" />
      </I18nProvider>,
    )

    expect(screen.getByText('Food')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByText(/400/)).toBeInTheDocument()
  })

  it('shows the empty message when there are no budgets', () => {
    render(
      <I18nProvider initialLang="en">
        <BudgetProgress items={[]} currency="EGP" />
      </I18nProvider>,
    )
    expect(screen.getByText('No budgets for this month')).toBeInTheDocument()
  })
})
