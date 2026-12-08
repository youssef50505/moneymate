import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api/client'
import type {
  BudgetStatus,
  CategoryReport,
  MonthlyReport,
  Page as PageType,
  Summary,
  Transaction,
} from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { BudgetProgress } from '../components/BudgetProgress'
import { CategoryChart } from '../components/CategoryChart'
import { ErrorAlert, Loading } from '../components/Feedback'
import { MonthlyChart } from '../components/MonthlyChart'
import { StatCard } from '../components/StatCard'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'
import {
  currentPeriod,
  firstDayOfMonth,
  formatCurrency,
  formatDate,
  lastDayOfMonth,
} from '../utils/format'

interface DashboardData {
  summary: Summary
  monthly: MonthlyReport
  byCategory: CategoryReport
  budgets: BudgetStatus
  recent: PageType<Transaction>
}

export function DashboardPage() {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const currency = user?.currency ?? 'EGP'
  const period = currentPeriod()

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const range = { date_from: firstDayOfMonth(period), date_to: lastDayOfMonth(period) }
    try {
      const [summary, monthly, byCategory, budgets, recent] = await Promise.all([
        api.reports.summary(range),
        api.reports.monthly({ months: 6 }),
        api.reports.byCategory({ ...range, kind: 'expense' }),
        api.reports.budgets(period),
        api.transactions.list({ page_size: 5 }),
      ])
      setData({ summary, monthly, byCategory, budgets, recent })
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setLoading(false)
    }
  }, [period, t])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <Loading />

  if (error) return <ErrorAlert message={error} onRetry={() => void load()} />

  if (!data) return null

  const { summary, monthly, byCategory, budgets, recent } = data

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('dashboard.title')}</h1>
          <p className="page-subtitle">{t('dashboard.subtitle')}</p>
        </div>
        <div className="page-actions">
          <Link className="btn btn--primary" to="/transactions">
            {t('tx.new')}
          </Link>
        </div>
      </div>

      <div className="grid grid-4">
        <StatCard
          variant="income"
          label={t('dashboard.income')}
          value={formatCurrency(summary.income, currency, lang)}
          meta={t('dashboard.thisMonth')}
        />
        <StatCard
          variant="expense"
          label={t('dashboard.expense')}
          value={formatCurrency(summary.expense, currency, lang)}
          meta={t('dashboard.thisMonth')}
        />
        <StatCard
          variant="net"
          label={t('dashboard.net')}
          value={formatCurrency(summary.net, currency, lang)}
          meta={`${summary.transaction_count} ${t('dashboard.txCount')}`}
        />
        <StatCard
          variant="balance"
          label={t('dashboard.balance')}
          value={formatCurrency(summary.accounts_balance, currency, lang)}
          meta={currency}
        />
      </div>

      <div className="grid grid-2">
        <section className="card chart-card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.monthlyTrend')}</h2>
          </div>
          <div className="card-body">
            <MonthlyChart data={monthly.months} currency={currency} />
          </div>
        </section>

        <section className="card chart-card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.byCategory')}</h2>
          </div>
          <div className="card-body">
            <CategoryChart items={byCategory.items} currency={currency} />
          </div>
        </section>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.budgets')}</h2>
            <Link className="btn btn--ghost btn--sm" to="/budgets">
              {t('dashboard.viewAll')}
            </Link>
          </div>
          <div className="card-body">
            <BudgetProgress
              items={budgets.items}
              currency={currency}
              emptyLabel={t('dashboard.noBudgets')}
            />
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.recent')}</h2>
            <Link className="btn btn--ghost btn--sm" to="/transactions">
              {t('dashboard.viewAll')}
            </Link>
          </div>
          <div className="card-body" style={{ paddingTop: 8 }}>
            {recent.items.length === 0 ? (
              <div className="empty">{t('dashboard.noTransactions')}</div>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {recent.items.map((transaction) => (
                  <li
                    key={transaction.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '11px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span
                      className="dot"
                      style={{ background: transaction.category?.color ?? '#94a3b8' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>
                        {transaction.note || transaction.category?.name || t('tx.uncategorized')}
                      </div>
                      <div className="cell-muted">
                        {formatDate(transaction.occurred_at, lang)} — {transaction.account.name}
                      </div>
                    </div>
                    <span
                      className={
                        transaction.kind === 'income' ? 'amount amount--income' : 'amount amount--expense'
                      }
                    >
                      {transaction.kind === 'income' ? '+' : '−'}
                      {formatCurrency(transaction.amount, currency, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
