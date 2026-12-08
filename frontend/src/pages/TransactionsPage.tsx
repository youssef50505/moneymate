import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { api } from '../api/client'
import type { Account, Category, Kind, Page as PageType, Transaction } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { ErrorAlert, Loading, SuccessAlert } from '../components/Feedback'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'
import {
  formatCurrency,
  formatDate,
  fromDateInputValue,
  toDateInputValue,
  todayInputValue,
} from '../utils/format'

interface Filters {
  kind: Kind | ''
  categoryId: string
  accountId: string
  search: string
  dateFrom: string
  dateTo: string
  page: number
}

interface FormState {
  kind: Kind
  amount: string
  accountId: string
  categoryId: string
  date: string
  note: string
}

const EMPTY_FORM: FormState = {
  kind: 'expense',
  amount: '',
  accountId: '',
  categoryId: '',
  date: todayInputValue(),
  note: '',
}

export function TransactionsPage() {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const currency = user?.currency ?? 'EGP'

  const [filters, setFilters] = useState<Filters>({
    kind: '',
    categoryId: '',
    accountId: '',
    search: '',
    dateFrom: '',
    dateTo: '',
    page: 1,
  })
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [result, setResult] = useState<PageType<Transaction> | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(filters.search), 350)
    return () => window.clearTimeout(timer)
  }, [filters.search])

  const loadReferenceData = useCallback(async () => {
    try {
      const [accountPage, categoryPage] = await Promise.all([
        api.accounts.list({ page_size: 100 }),
        api.categories.list({ page_size: 100 }),
      ])
      setAccounts(accountPage.items)
      setCategories(categoryPage.items)
    } catch (caught) {
      setError(describeError(caught, t))
    }
  }, [t])

  const loadTransactions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const page = await api.transactions.list({
        kind: filters.kind || undefined,
        category_id: filters.categoryId || undefined,
        account_id: filters.accountId || undefined,
        search: debouncedSearch || undefined,
        date_from: filters.dateFrom || undefined,
        date_to: filters.dateTo || undefined,
        page: filters.page,
        page_size: 10,
      })
      setResult(page)
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setLoading(false)
    }
  }, [filters.kind, filters.categoryId, filters.accountId, filters.dateFrom, filters.dateTo, filters.page, debouncedSearch, t])

  useEffect(() => {
    void loadReferenceData()
  }, [loadReferenceData])

  useEffect(() => {
    void loadTransactions()
  }, [loadTransactions])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const categoryOptions = useMemo(
    () => categories.filter((category) => category.kind === form.kind),
    [categories, form.kind],
  )

  function openCreate() {
    setEditing(null)
    setForm({ ...EMPTY_FORM, accountId: accounts[0]?.id ?? '' })
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(transaction: Transaction) {
    setEditing(transaction)
    setForm({
      kind: transaction.kind,
      amount: String(transaction.amount),
      accountId: transaction.account.id,
      categoryId: transaction.category?.id ?? '',
      date: toDateInputValue(transaction.occurred_at),
      note: transaction.note ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.accountId) {
      setFormError(t('tx.selectAccount'))
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError(t('errors.validation'))
      return
    }

    setSaving(true)
    setFormError(null)
    const payload = {
      account_id: form.accountId,
      category_id: form.categoryId || null,
      kind: form.kind,
      amount: Math.round(amount * 100) / 100,
      occurred_at: fromDateInputValue(form.date),
      note: form.note.trim() || null,
    }

    try {
      if (editing) await api.transactions.update(editing.id, payload)
      else await api.transactions.create(payload)
      setModalOpen(false)
      setNotice(t('tx.saved'))
      await loadTransactions()
    } catch (caught) {
      setFormError(describeError(caught, t))
    } finally {
      setSaving(false)
    }
  }

  async function remove(transaction: Transaction) {
    if (!window.confirm(t('common.confirmDelete'))) return
    try {
      await api.transactions.remove(transaction.id)
      setNotice(t('tx.deleted'))
      await loadTransactions()
    } catch (caught) {
      setError(describeError(caught, t))
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('tx.title')}</h1>
          <p className="page-subtitle">{t('tx.subtitle')}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <PlusIcon />
            {t('tx.new')}
          </button>
        </div>
      </div>

      {notice ? <SuccessAlert message={notice} /> : null}
      {error ? <ErrorAlert message={error} onRetry={() => void loadTransactions()} /> : null}

      <section className="card">
        <div className="card-body">
          <div className="filters">
            <div className="field">
              <label className="field-label" htmlFor="filter-kind">
                {t('tx.kind')}
              </label>
              <select
                id="filter-kind"
                className="select"
                value={filters.kind}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    kind: event.target.value as Filters['kind'],
                    page: 1,
                  }))
                }
              >
                <option value="">{t('tx.allKinds')}</option>
                <option value="income">{t('tx.income')}</option>
                <option value="expense">{t('tx.expense')}</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="filter-category">
                {t('tx.category')}
              </label>
              <select
                id="filter-category"
                className="select"
                value={filters.categoryId}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, categoryId: event.target.value, page: 1 }))
                }
              >
                <option value="">{t('tx.allCategories')}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="filter-account">
                {t('tx.account')}
              </label>
              <select
                id="filter-account"
                className="select"
                value={filters.accountId}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, accountId: event.target.value, page: 1 }))
                }
              >
                <option value="">{t('tx.allAccounts')}</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="filter-from">
                {t('common.from')}
              </label>
              <input
                id="filter-from"
                className="input"
                type="date"
                value={filters.dateFrom}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, dateFrom: event.target.value, page: 1 }))
                }
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="filter-to">
                {t('common.to')}
              </label>
              <input
                id="filter-to"
                className="input"
                type="date"
                value={filters.dateTo}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, dateTo: event.target.value, page: 1 }))
                }
              />
            </div>

            <div className="field filter-search">
              <label className="field-label" htmlFor="filter-search">
                {t('common.search')}
              </label>
              <input
                id="filter-search"
                className="input"
                type="search"
                placeholder={t('tx.searchPlaceholder')}
                value={filters.search}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, search: event.target.value, page: 1 }))
                }
              />
            </div>
          </div>
        </div>
      </section>

      <div className="table-wrap">
        {loading ? (
          <Loading />
        ) : !result || result.items.length === 0 ? (
          <div className="table-empty">{t('tx.empty')}</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('tx.date')}</th>
                <th>{t('tx.note')}</th>
                <th>{t('tx.category')}</th>
                <th>{t('tx.account')}</th>
                <th>{t('tx.kind')}</th>
                <th style={{ textAlign: 'end' }}>{t('tx.amount')}</th>
                <th style={{ textAlign: 'end' }}>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="cell-muted">{formatDate(transaction.occurred_at, lang)}</td>
                  <td>{transaction.note || '—'}</td>
                  <td>
                    {transaction.category ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span className="dot" style={{ background: transaction.category.color }} />
                        {transaction.category.name}
                      </span>
                    ) : (
                      <span className="cell-muted">{t('tx.uncategorized')}</span>
                    )}
                  </td>
                  <td className="cell-muted">{transaction.account.name}</td>
                  <td>
                    <span
                      className={
                        transaction.kind === 'income' ? 'badge badge--income' : 'badge badge--expense'
                      }
                    >
                      {transaction.kind === 'income' ? t('tx.income') : t('tx.expense')}
                    </span>
                  </td>
                  <td style={{ textAlign: 'end' }}>
                    <span
                      className={
                        transaction.kind === 'income' ? 'amount amount--income' : 'amount amount--expense'
                      }
                    >
                      {transaction.kind === 'income' ? '+' : '−'}
                      {formatCurrency(transaction.amount, currency, lang)}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => openEdit(transaction)}
                        aria-label={t('common.edit')}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => void remove(transaction)}
                        aria-label={t('common.delete')}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {result ? (
        <Pagination
          page={result.page}
          pages={result.pages}
          total={result.total}
          onChange={(page) => setFilters((prev) => ({ ...prev, page }))}
        />
      ) : null}

      <Modal
        open={modalOpen}
        title={editing ? t('tx.edit') : t('tx.new')}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="transaction-form" className="btn btn--primary" disabled={saving}>
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </>
        }
      >
        <form id="transaction-form" className="form-grid" onSubmit={submitForm}>
          {formError ? (
            <div className="alert alert--error span-2" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="field">
            <label className="field-label" htmlFor="form-kind">
              {t('tx.kind')}
            </label>
            <select
              id="form-kind"
              className="select"
              value={form.kind}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  kind: event.target.value as Kind,
                  categoryId: '',
                }))
              }
            >
              <option value="expense">{t('tx.expense')}</option>
              <option value="income">{t('tx.income')}</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="form-amount">
              {t('tx.amount')}
            </label>
            <input
              id="form-amount"
              className="input"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.amount}
              onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="form-account">
              {t('tx.account')}
            </label>
            <select
              id="form-account"
              className="select"
              value={form.accountId}
              required
              onChange={(event) => setForm((prev) => ({ ...prev, accountId: event.target.value }))}
            >
              <option value="">{t('tx.selectAccount')}</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="form-category">
              {t('tx.category')}
            </label>
            <select
              id="form-category"
              className="select"
              value={form.categoryId}
              onChange={(event) => setForm((prev) => ({ ...prev, categoryId: event.target.value }))}
            >
              <option value="">{t('tx.selectCategory')}</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="form-date">
              {t('tx.date')}
            </label>
            <input
              id="form-date"
              className="input"
              type="date"
              value={form.date}
              onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="form-note">
              {t('tx.note')} <span className="field-hint">({t('common.optional')})</span>
            </label>
            <input
              id="form-note"
              className="input"
              type="text"
              maxLength={255}
              placeholder={t('tx.notesPlaceholder')}
              value={form.note}
              onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
