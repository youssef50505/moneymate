import { describe, expect, it } from 'vitest'

import {
  currentPeriod,
  formatCurrency,
  formatMonth,
  fromDateInputValue,
  lastDayOfMonth,
  percent,
  toDateInputValue,
} from '../utils/format'

describe('formatCurrency', () => {
  it('formats Egyptian pounds with Latin digits in Arabic', () => {
    const value = formatCurrency(1250.5, 'EGP', 'ar')
    expect(value).toContain('1,250.5')
    expect(value).toMatch(/ج\.م|E£|EGP/)
  })

  it('formats US dollars in English', () => {
    expect(formatCurrency(1234.5, 'USD', 'en')).toBe('$1,234.5')
  })

  it('formats a valid but uncommon currency code without throwing', () => {
    const value = formatCurrency(10, 'XYZ', 'en')
    expect(value).toContain('XYZ')
    expect(value).toContain('10')
  })
})

describe('date helpers', () => {
  it('formats a period as a month name', () => {
    expect(formatMonth('2026-03', 'en')).toBe('March 2026')
    expect(formatMonth('2026-03', 'ar')).toContain('2026')
  })

  it('returns the last day of a month', () => {
    expect(lastDayOfMonth('2026-02')).toBe('2026-02-28')
    expect(lastDayOfMonth('2024-02')).toBe('2024-02-29')
  })

  it('round-trips a date input value', () => {
    const iso = fromDateInputValue('2026-03-15')
    expect(toDateInputValue(iso)).toBe('2026-03-15')
  })

  it('produces a YYYY-MM period for the current month', () => {
    expect(currentPeriod()).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
  })
})

describe('percent', () => {
  it('rounds to the nearest whole percent', () => {
    expect(percent(1, 3)).toBe(33)
    expect(percent(50, 100)).toBe(50)
  })

  it('returns zero when the total is zero', () => {
    expect(percent(5, 0)).toBe(0)
  })
})
