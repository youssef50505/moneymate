import type { Lang } from '../i18n'

const NUMBER_LOCALE: Record<Lang, string> = {
  ar: 'ar-EG-u-nu-latn',
  en: 'en-US',
}

export function formatCurrency(value: number, currency: string, lang: Lang): string {
  try {
    return new Intl.NumberFormat(NUMBER_LOCALE[lang], {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[lang], { maximumFractionDigits: 2 }).format(value)
}

export function formatDate(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(NUMBER_LOCALE[lang], { dateStyle: 'medium' }).format(date)
}

export function formatMonth(period: string, lang: Lang): string {
  const [year, month] = period.split('-').map(Number)
  if (!year || !month) return period
  const date = new Date(Date.UTC(year, month - 1, 1))
  return new Intl.DateTimeFormat(NUMBER_LOCALE[lang], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatMonthShort(period: string, lang: Lang): string {
  const [year, month] = period.split('-').map(Number)
  if (!year || !month) return period
  const date = new Date(Date.UTC(year, month - 1, 1))
  return new Intl.DateTimeFormat(NUMBER_LOCALE[lang], {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(date)
}

export function currentPeriod(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function todayInputValue(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function toDateInputValue(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return todayInputValue()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function fromDateInputValue(value: string): string {
  return new Date(`${value}T12:00:00`).toISOString()
}

export function firstDayOfMonth(period: string): string {
  return `${period}-01`
}

export function lastDayOfMonth(period: string): string {
  const [year, month] = period.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${period}-${String(last).padStart(2, '0')}`
}

export function percent(value: number, total: number): number {
  if (!total) return 0
  return Math.round((value / total) * 100)
}
