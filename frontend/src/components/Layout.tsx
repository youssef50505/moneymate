import { NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { useI18n } from '../i18n'
import {
  BudgetsIcon,
  CategoriesIcon,
  DashboardIcon,
  LogoutIcon,
  ProfileIcon,
  TransactionsIcon,
} from './icons'

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.dashboard', Icon: DashboardIcon },
  { to: '/transactions', labelKey: 'nav.transactions', Icon: TransactionsIcon },
  { to: '/categories', labelKey: 'nav.categories', Icon: CategoriesIcon },
  { to: '/budgets', labelKey: 'nav.budgets', Icon: BudgetsIcon },
  { to: '/profile', labelKey: 'nav.profile', Icon: ProfileIcon },
] as const

export function Layout() {
  const { t, lang, setLang } = useI18n()
  const { user, logout } = useAuth()

  const initials = (user?.full_name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">M</div>
          <div>
            <div className="brand-name">{t('app.name')}</div>
            <div className="brand-tagline">{t('app.tagline')}</div>
          </div>
        </div>

        <nav className="nav" aria-label={t('nav.main')}>
          <div className="nav-section-title">{t('nav.main')}</div>
          {NAV_ITEMS.map(({ to, labelKey, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <Icon />
              <span>{t(labelKey)}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-note">MoneyMate 1.0.0</div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-actions">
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

            {user ? (
              <div className="user-chip">
                <span className="avatar">{initials || 'M'}</span>
                <span className="who">
                  <span className="name">{user.full_name}</span>
                  <span className="email">{user.email}</span>
                </span>
              </div>
            ) : null}

            <button
              type="button"
              className="btn-icon"
              onClick={() => void logout()}
              title={t('profile.logout')}
              aria-label={t('profile.logout')}
            >
              <LogoutIcon />
            </button>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
