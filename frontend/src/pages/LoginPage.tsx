import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { useI18n } from '../i18n'
import { describeError } from '../utils/errors'

export function LoginPage() {
  const { t, lang, setLang } = useI18n()
  const { login, status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'authenticated') {
    const target = (location.state as { from?: string } | null)?.from ?? '/'
    return <Navigate to={target} replace />
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate('/', { replace: true })
    } catch (caught) {
      setError(describeError(caught, t))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-side">
        <div>
          <div className="sidebar-brand">
            <div className="brand-mark">M</div>
            <div>
              <div className="brand-name">{t('app.name')}</div>
              <div className="brand-tagline">{t('app.tagline')}</div>
            </div>
          </div>
          <h2 style={{ marginTop: 40 }}>{t('auth.hero.title')}</h2>
        </div>
        <ul className="auth-features">
          <li>
            <span className="tick">1</span>
            <span>{t('auth.hero.point1')}</span>
          </li>
          <li>
            <span className="tick">2</span>
            <span>{t('auth.hero.point2')}</span>
          </li>
          <li>
            <span className="tick">3</span>
            <span>{t('auth.hero.point3')}</span>
          </li>
        </ul>
      </aside>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="topbar-actions" style={{ justifyContent: 'space-between' }}>
            <div>
              <h1>{t('auth.login.title')}</h1>
              <p className="subtitle">{t('auth.login.subtitle')}</p>
            </div>
            <div className="lang-toggle" role="group" aria-label={t('profile.language')}>
              <button
                type="button"
                className={lang === 'ar' ? 'active' : ''}
                onClick={() => setLang('ar')}
              >
                عربي
              </button>
              <button
                type="button"
                className={lang === 'en' ? 'active' : ''}
                onClick={() => setLang('en')}
              >
                EN
              </button>
            </div>
          </div>

          {error ? (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          ) : null}

          <form className="auth-form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="field-label" htmlFor="email">
                {t('auth.email')}
              </label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="password">
                {t('auth.password')}
              </label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? t('common.loading') : t('auth.login.submit')}
            </button>
          </form>

          <p className="auth-switch">
            {t('auth.login.noAccount')}{' '}
            <Link to="/register">{t('auth.login.createAccount')}</Link>
          </p>
        </div>
      </section>
    </div>
  )
}
