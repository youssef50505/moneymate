import { useEffect, useState, type FormEvent } from 'react'

import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { ErrorAlert, SuccessAlert } from '../components/Feedback'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'
import { formatDate } from '../utils/format'

const CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR', 'AED', 'GBP']

export function ProfilePage() {
  const { t, lang } = useI18n()
  const { user, saveProfile, logout } = useAuth()

  const [fullName, setFullName] = useState(user?.full_name ?? '')
  const [currency, setCurrency] = useState(user?.currency ?? 'EGP')
  const [locale, setLocale] = useState(user?.locale ?? 'ar')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  useEffect(() => {
    if (user) {
      setFullName(user.full_name)
      setCurrency(user.currency)
      setLocale(user.locale)
    }
  }, [user])

  async function onSubmitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await saveProfile({ full_name: fullName.trim(), currency, locale })
      setNotice(t('profile.saved'))
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setSaving(false)
    }
  }

  async function onSubmitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordBusy(true)
    setPasswordError(null)
    setPasswordNotice(null)
    try {
      await api.changePassword(currentPassword, newPassword)
      setPasswordNotice(t('profile.passwordChanged'))
      setCurrentPassword('')
      setNewPassword('')
      await logout()
    } catch (caught) {
      setPasswordError(describeError(caught, t))
    } finally {
      setPasswordBusy(false)
    }
  }

  if (!user) return null

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('profile.title')}</h1>
          <p className="page-subtitle">{t('profile.subtitle')}</p>
        </div>
      </div>

      {notice ? <SuccessAlert message={notice} /> : null}
      {error ? <ErrorAlert message={error} /> : null}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">{t('profile.personal')}</h2>
          </div>
          <div className="card-body">
            <form className="auth-form" onSubmit={onSubmitProfile}>
              <div className="field">
                <label className="field-label" htmlFor="profile-name">
                  {t('auth.fullName')}
                </label>
                <input
                  id="profile-name"
                  className="input"
                  type="text"
                  value={fullName}
                  required
                  onChange={(event) => setFullName(event.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="profile-email">
                  {t('auth.email')}
                </label>
                <input
                  id="profile-email"
                  className="input"
                  type="email"
                  value={user.email}
                  disabled
                  readOnly
                />
              </div>

              <div className="form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="profile-currency">
                    {t('profile.currency')}
                  </label>
                  <select
                    id="profile-currency"
                    className="select"
                    value={currency}
                    onChange={(event) => setCurrency(event.target.value)}
                  >
                    {CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="profile-locale">
                    {t('profile.language')}
                  </label>
                  <select
                    id="profile-locale"
                    className="select"
                    value={locale}
                    onChange={(event) => setLocale(event.target.value)}
                  >
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </form>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">{t('profile.password')}</h2>
          </div>
          <div className="card-body">
            {passwordNotice ? <SuccessAlert message={passwordNotice} /> : null}
            {passwordError ? <ErrorAlert message={passwordError} /> : null}
            <form className="auth-form" onSubmit={onSubmitPassword}>
              <div className="field">
                <label className="field-label" htmlFor="current-password">
                  {t('profile.currentPassword')}
                </label>
                <input
                  id="current-password"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="new-password">
                  {t('profile.newPassword')}
                </label>
                <input
                  id="new-password"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
                <span className="field-hint">{t('auth.passwordHint')}</span>
              </div>
              <button type="submit" className="btn btn--ghost" disabled={passwordBusy}>
                {passwordBusy ? t('common.saving') : t('profile.changePassword')}
              </button>
            </form>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">{t('profile.session')}</h2>
        </div>
        <div className="card-body" style={{ display: 'grid', gap: 12 }}>
          <div className="cell-muted">
            {t('profile.memberSince')}: {formatDate(user.created_at, lang)}
          </div>
          <button type="button" className="btn btn--danger" onClick={() => void logout()}>
            {t('profile.logout')}
          </button>
        </div>
      </section>
    </>
  )
}
