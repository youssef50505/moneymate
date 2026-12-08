import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { api } from '../api/client'
import type { Category, Kind } from '../api/types'
import { ErrorAlert, Loading, SuccessAlert } from '../components/Feedback'
import { Modal } from '../components/Modal'
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'

interface FormState {
  name: string
  kind: Kind
  color: string
}

const EMPTY_FORM: FormState = { name: '', kind: 'expense', color: '#4f46e5' }

export function CategoriesPage() {
  const { t } = useI18n()

  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const page = await api.categories.list({ page_size: 100 })
      setCategories(page.items)
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(category: Category) {
    setEditing(category)
    setForm({ name: category.name, kind: category.kind, color: category.color })
    setFormError(null)
    setModalOpen(true)
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.name.trim().length === 0) {
      setFormError(t('errors.validation'))
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await api.categories.update(editing.id, { ...form, name: form.name.trim() })
      } else {
        await api.categories.create({ ...form, name: form.name.trim() })
      }
      setModalOpen(false)
      setNotice(t('cat.saved'))
      await load()
    } catch (caught) {
      setFormError(describeError(caught, t))
    } finally {
      setSaving(false)
    }
  }

  async function remove(category: Category) {
    if (!window.confirm(t('common.confirmDelete'))) return
    try {
      await api.categories.remove(category.id)
      setNotice(t('cat.deleted'))
      await load()
    } catch (caught) {
      setError(describeError(caught, t))
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('cat.title')}</h1>
          <p className="page-subtitle">{t('cat.subtitle')}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <PlusIcon />
            {t('cat.new')}
          </button>
        </div>
      </div>

      {notice ? <SuccessAlert message={notice} /> : null}
      {error ? <ErrorAlert message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <Loading />
      ) : categories.length === 0 ? (
        <div className="card">
          <div className="empty">{t('cat.empty')}</div>
        </div>
      ) : (
        <div className="category-grid">
          {categories.map((category) => (
            <article className="category-card" key={category.id}>
              <div className="category-card-head">
                <div className="category-name">
                  <span
                    className="dot"
                    style={{ background: category.color, width: 12, height: 12 }}
                  />
                  <span>{category.name}</span>
                </div>
                <div className="category-actions">
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => openEdit(category)}
                    aria-label={t('common.edit')}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => void remove(category)}
                    aria-label={t('common.delete')}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
              <div>
                <span
                  className={
                    category.kind === 'income' ? 'badge badge--income' : 'badge badge--expense'
                  }
                >
                  {category.kind === 'income' ? t('tx.income') : t('tx.expense')}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? t('cat.edit') : t('cat.new')}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              form="category-form"
              className="btn btn--primary"
              disabled={saving}
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </>
        }
      >
        <form id="category-form" className="form-grid" onSubmit={submitForm}>
          {formError ? (
            <div className="alert alert--error span-2" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="field span-2">
            <label className="field-label" htmlFor="category-name">
              {t('cat.name')}
            </label>
            <input
              id="category-name"
              className="input"
              type="text"
              maxLength={60}
              required
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="category-kind">
              {t('cat.kind')}
            </label>
            <select
              id="category-kind"
              className="select"
              value={form.kind}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, kind: event.target.value as Kind }))
              }
            >
              <option value="expense">{t('tx.expense')}</option>
              <option value="income">{t('tx.income')}</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="category-color">
              {t('cat.color')}
            </label>
            <input
              id="category-color"
              className="input"
              type="color"
              style={{ padding: 4, height: 42 }}
              value={form.color}
              onChange={(event) => setForm((prev) => ({ ...prev, color: event.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
