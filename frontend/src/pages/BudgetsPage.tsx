import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { api } from '../api/client'
import type { BudgetStatus, Category } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { progressTone, progressWidth } from '../components/BudgetProgress'
import { ErrorAlert, Loading, SuccessAlert } from '../components/Feedback'
import { Modal } from '../components/Modal'
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'
import { currentPeriod, formatCurrency, formatMonth } from '../utils/format'

export function BudgetsPage() {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const currency = user?.currency ?? 'EGP'

  const [period, setPeriod] = useState(currentPeriod())
  const [status, setStatus] = useState<BudgetStatus | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [report, categoryPage] = await Promise.all([
        api.reports.budgets(period),
        api.categories.list({ kind: 'expense', page_size: 100 }),
      ])
      setStatus(report)
      setCategories(categoryPage.items)
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setLoading(false)
    }
  }, [period, t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const availableCategories = useMemo(() => {
    const used = new Set(status?.items.map((item) => item.category_id) ?? [])
    return categories.filter((category) => !used.has(category.id))
  }, [status, categories])

  function openCreate() {
    setEditingId(null)
    setCategoryId(availableCategories[0]?.id ?? '')
    setAmount('')
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(budgetId: string, currentAmount: number) {
    setEditingId(budgetId)
    setAmount(String(currentAmount))
    setFormError(null)
    setModalOpen(true)
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setFormError(t('errors.validation'))
      return
    }
    if (!editingId && !categoryId) {
      setFormError(t('tx.selectCategory'))
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      if (editingId) {
        await api.budgets.update(editingId, { amount: value })
      } else {
        await api.budgets.create({ category_id: categoryId, period, amount: value })
      }
      setModalOpen(false)
      setNotice(t('bud.saved'))
      await load()
    } catch (caught) {
      setFormError(describeError(caught, t))
    } finally {
      setSaving(false)
    }
  }

  async function remove(budgetId: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    try {
      await api.budgets.remove(budgetId)
      setNotice(t('bud.deleted'))
      await load()
    } catch (caught) {
      setError(describeError(caught, t))
    }
  }

  const editingItem = status?.items.find((item) => item.budget_id === editingId) ?? null

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('bud.title')}</h1>
          <p className="page-subtitle">{t('bud.subtitle')}</p>
        </div>
        <div className="page-actions">
          <div className="field">
            <label className="field-label" htmlFor="budget-period">
              {t('bud.month')}
            </label>
            <input
              id="budget-period"
              className="input"
              type="month"
              value={period}
              onChange={(event) => setPeriod(event.target.value || currentPeriod())}
            />
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={openCreate}
            disabled={availableCategories.length === 0}
          >
            <PlusIcon />
            {t('bud.new')}
          </button>
        </div>
      </div>

      {notice ? <SuccessAlert message={notice} /> : null}
      {error ? <ErrorAlert message={error} onRetry={() => void load()} /> : null}

      {loading || !status ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-2">
            <section className="card stat stat--net">
              <div className="stat-label">{t('bud.totalBudget')}</div>
              <div className="stat-value">
                {formatCurrency(status.total_budget, currency, lang)}
              </div>
              <div className="stat-meta">{formatMonth(period, lang)}</div>
            </section>
            <section className="card stat stat--expense">
              <div className="stat-label">{t('bud.totalSpent')}</div>
              <div className="stat-value">
                {formatCurrency(status.total_spent, currency, lang)}
              </div>
              <div className="stat-meta">{formatMonth(period, lang)}</div>
            </section>
          </div>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">{formatMonth(period, lang)}</h2>
            </div>
            <div className="card-body">
              {status.items.length === 0 ? (
                <div className="empty">{t('bud.empty')}</div>
              ) : (
                <div className="table-wrap" style={{ border: 0 }}>
                  <table className="data-table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>{t('tx.category')}</th>
                        <th>{t('bud.limit')}</th>
                        <th>{t('bud.spent')}</th>
                        <th>{t('bud.remaining')}</th>
                        <th style={{ width: '24%' }}>{t('bud.usage')}</th>
                        <th style={{ textAlign: 'end' }}>{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {status.items.map((item) => {
                        const tone = progressTone(item)
                        return (
                          <tr key={item.budget_id}>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                <span className="dot" style={{ background: item.color }} />
                                {item.category_name}
                                {item.is_over ? (
                                  <span className="badge badge--expense">{t('bud.over')}</span>
                                ) : null}
                              </span>
                            </td>
                            <td className="amount">{formatCurrency(item.amount, currency, lang)}</td>
                            <td className="amount">{formatCurrency(item.spent, currency, lang)}</td>
                            <td
                              className={
                                item.remaining < 0
                                  ? 'amount amount--expense'
                                  : 'amount amount--income'
                              }
                            >
                              {formatCurrency(item.remaining, currency, lang)}
                            </td>
                            <td>
                              <div className="progress" style={{ minWidth: 110 }}>
                                <div
                                  className={
                                    tone === 'over'
                                      ? 'progress-bar progress-bar--over'
                                      : tone === 'warning'
                                        ? 'progress-bar progress-bar--warning'
                                        : 'progress-bar'
                                  }
                                  style={{ width: `${progressWidth(item)}%` }}
                                />
                              </div>
                              <span className="cell-muted">{Math.round(item.usage_percent)}%</span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-icon"
                                  aria-label={t('common.edit')}
                                  onClick={() => openEdit(item.budget_id, item.amount)}
                                >
                                  <EditIcon />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon"
                                  aria-label={t('common.delete')}
                                  onClick={() => void remove(item.budget_id)}
                                >
                                  <TrashIcon />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <Modal
        open={modalOpen}
        title={editingId ? t('bud.edit') : t('bud.new')}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="budget-form" className="btn btn--primary" disabled={saving}>
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </>
        }
      >
        <form id="budget-form" className="form-grid" onSubmit={submitForm}>
          {formError ? (
            <div className="alert alert--error span-2" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="field span-2">
            <label className="field-label" htmlFor="budget-category">
              {t('tx.category')}
            </label>
            <select
              id="budget-category"
              className="select"
              value={editingId ? (editingItem?.category_id ?? '') : categoryId}
              disabled={Boolean(editingId)}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {editingId && editingItem ? (
                <option value={editingItem.category_id}>{editingItem.category_name}</option>
              ) : (
                availableCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="budget-amount">
              {t('bud.limit')}
            </label>
            <input
              id="budget-amount"
              className="input"
              type="number"
              min="1"
              step="0.01"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
