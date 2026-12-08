import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { AuthProvider } from '../auth/AuthContext'
import { ProtectedRoute } from '../components/ProtectedRoute'
import { I18nProvider } from '../i18n'

describe('ProtectedRoute', () => {
  it('redirects anonymous visitors to the login page', async () => {
    render(
      <I18nProvider initialLang="en">
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<ProtectedRoute />}>
                <Route index element={<div>private-dashboard</div>} />
              </Route>
              <Route path="/login" element={<div>login-page</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    )

    expect(await screen.findByText('login-page')).toBeInTheDocument()
    expect(screen.queryByText('private-dashboard')).not.toBeInTheDocument()
  })
})
