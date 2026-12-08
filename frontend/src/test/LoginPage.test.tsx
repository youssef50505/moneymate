import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../auth/AuthContext'
import { I18nProvider } from '../i18n'
import { LoginPage } from '../pages/LoginPage'

function renderLogin() {
  return render(
    <I18nProvider initialLang="en">
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>dashboard-page</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>,
  )
}

function sessionBody() {
  return {
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    token_type: 'bearer',
    expires_in: 900,
    user: {
      id: 'u1',
      email: 'youssef@example.com',
      full_name: 'Youssef Hassan',
      currency: 'EGP',
      locale: 'ar',
      is_active: true,
      created_at: '2026-12-08T00:00:00Z',
    },
  }
}

describe('LoginPage', () => {
  it('renders the sign-in form', () => {
    renderLogin()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('signs in and lands on the dashboard', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(sessionBody()), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    renderLogin()
    await user.type(screen.getByLabelText('Email'), 'youssef@example.com')
    await user.type(screen.getByLabelText('Password'), 'Sup3rSecret!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(screen.getByText('dashboard-page')).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows the API error when the credentials are rejected', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: { code: 'invalid_credentials', message: 'Email or password is incorrect.' },
            }),
            { status: 401 },
          ),
      ),
    )

    renderLogin()
    await user.type(screen.getByLabelText('Email'), 'youssef@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
  })
})
