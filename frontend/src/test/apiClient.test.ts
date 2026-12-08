import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, ApiError, getTokens, setTokens } from '../api/client'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => setTokens(null))

describe('api client', () => {
  it('sends the access token on authenticated calls', async () => {
    setTokens({ access_token: 'access-1', refresh_token: 'refresh-1' })
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: 'u1',
        email: 'youssef@example.com',
        full_name: 'Youssef',
        currency: 'EGP',
        locale: 'ar',
        is_active: true,
        created_at: '2026-12-08T00:00:00Z',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const user = await api.me()

    expect(user.email).toBe('youssef@example.com')
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers
    expect((headers as Headers).get('Authorization')).toBe('Bearer access-1')
  })

  it('refreshes once on 401 and retries the original request', async () => {
    setTokens({ access_token: 'expired', refresh_token: 'refresh-1' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { code: 'token_expired' } }, 401))
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: 'fresh',
          refresh_token: 'refresh-2',
          token_type: 'bearer',
          expires_in: 900,
          user: { id: 'u1' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: 'u1',
          email: 'youssef@example.com',
          full_name: 'Youssef',
          currency: 'EGP',
          locale: 'ar',
          is_active: true,
          created_at: '2026-12-08T00:00:00Z',
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const user = await api.me()

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(user.email).toBe('youssef@example.com')
    expect(getTokens()?.refresh_token).toBe('refresh-2')
  })

  it('surfaces the API error envelope as an ApiError', async () => {
    setTokens({ access_token: 'access-1', refresh_token: 'refresh-1' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          { error: { code: 'duplicate_account', message: 'An account with this name already exists.' } },
          409,
        ),
      ),
    )

    await expect(
      api.accounts.create({ name: 'Cash' }),
    ).rejects.toMatchObject({ code: 'duplicate_account', status: 409 })
  })

  it('clears the session when the refresh itself fails', async () => {
    setTokens({ access_token: 'expired', refresh_token: 'refresh-1' })
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ error: { code: 'token_expired' } }, 401))
        .mockResolvedValueOnce(jsonResponse({ error: { code: 'invalid_token' } }, 401)),
    )

    await expect(api.me()).rejects.toBeInstanceOf(ApiError)
    expect(getTokens()).toBeNull()
  })
})
