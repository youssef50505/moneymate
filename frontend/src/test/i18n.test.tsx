import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { I18nProvider, useI18n } from '../i18n'

function Probe() {
  const { t, lang, dir, setLang } = useI18n()
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="dir">{dir}</span>
      <span data-testid="title">{t('dashboard.title')}</span>
      <span data-testid="interpolated">{t('common.page')}</span>
      <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
        toggle
      </button>
    </div>
  )
}

describe('i18n', () => {
  it('renders Arabic by default with RTL direction', () => {
    render(
      <I18nProvider initialLang="ar">
        <Probe />
      </I18nProvider>,
    )
    expect(screen.getByTestId('lang')).toHaveTextContent('ar')
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl')
    expect(screen.getByTestId('title')).toHaveTextContent('لوحة التحكم')
  })

  it('switches to English and updates the document direction', async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider initialLang="ar">
        <Probe />
      </I18nProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'toggle' }))

    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('dir')).toHaveTextContent('ltr')
    expect(screen.getByTestId('title')).toHaveTextContent('Dashboard')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('remembers the chosen language in local storage', async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider initialLang="ar">
        <Probe />
      </I18nProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'toggle' }))
    expect(window.localStorage.getItem('moneymate.lang')).toBe('en')
  })
})
