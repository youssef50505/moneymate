import { useI18n } from '../i18n'
import type { BudgetStatusItem } from '../api/types'
import { formatCurrency } from '../utils/format'

interface BudgetProgressProps {
  items: BudgetStatusItem[]
  currency: string
  emptyLabel?: string
}

export function progressWidth(item: BudgetStatusItem): number {
  if (item.amount <= 0) return 0
  return Math.min(100, Math.round((item.spent / item.amount) * 100))
}

export function progressTone(item: BudgetStatusItem): 'over' | 'warning' | 'ok' {
  if (item.is_over) return 'over'
  if (item.usage_percent >= 80) return 'warning'
  return 'ok'
}

export function BudgetProgress({ items, currency, emptyLabel }: BudgetProgressProps) {
  const { t, lang } = useI18n()

  if (items.length === 0) {
    return <div className="empty">{emptyLabel ?? t('bud.empty')}</div>
  }

  return (
    <div>
      {items.map((item) => {
        const tone = progressTone(item)
        const width = progressWidth(item)
        return (
          <div className="budget-row" key={item.budget_id}>
            <div className="budget-row-head">
              <span className="dot" style={{ background: item.color }} />
              <span>{item.category_name}</span>
              {item.is_over ? <span className="badge badge--expense">{t('bud.over')}</span> : null}
            </div>
            <div className="budget-row-values">
              {formatCurrency(item.spent, currency, lang)} /{' '}
              {formatCurrency(item.amount, currency, lang)}
            </div>
            <div className="progress" role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={
                  tone === 'over'
                    ? 'progress-bar progress-bar--over'
                    : tone === 'warning'
                      ? 'progress-bar progress-bar--warning'
                      : 'progress-bar'
                }
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
