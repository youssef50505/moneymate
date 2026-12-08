import type {
  Account,
  AuthResponse,
  Budget,
  BudgetStatus,
  Category,
  CategoryReport,
  Kind,
  MonthlyReport,
  Page,
  Summary,
  Transaction,
  TransactionFilters,
  User,
} from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1'
const STORAGE_KEY = 'moneymate.tokens'

export interface TokenPair {
  access_token: string
  refresh_token: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

let tokens: TokenPair | null = loadTokens()
let refreshPromise: Promise<boolean> | null = null

function loadTokens(): TokenPair | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as TokenPair
    return parsed.access_token && parsed.refresh_token ? parsed : null
  } catch {
    return null
  }
}

export function getTokens(): TokenPair | null {
  return tokens
}

export function setTokens(next: TokenPair | null): void {
  tokens = next
  if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  else window.localStorage.removeItem(STORAGE_KEY)
}

async function toApiError(response: Response): Promise<ApiError> {
  let code = 'error'
  let message = response.statusText || 'Request failed'
  let details: unknown
  try {
    const body = (await response.json()) as {
      error?: { code?: string; message?: string; details?: unknown }
    }
    if (body?.error) {
      code = body.error.code ?? code
      message = body.error.message ?? message
      details = body.error.details
    }
  } catch {
    /* the body was not JSON, keep the status text */
  }
  return new ApiError(response.status, code, message, details)
}

async function refreshTokens(): Promise<boolean> {
  if (!tokens?.refresh_token) return false
  if (!refreshPromise) {
    const current = tokens.refresh_token
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: current }),
        })
        if (!response.ok) {
          setTokens(null)
          return false
        }
        const data = (await response.json()) as AuthResponse
        setTokens({ access_token: data.access_token, refresh_token: data.refresh_token })
        return true
      } catch {
        setTokens(null)
        return false
      } finally {
        refreshPromise = null
      }
    })()
  }
  return refreshPromise
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  if (tokens?.access_token) headers.set('Authorization', `Bearer ${tokens.access_token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'network_error', 'Network request failed')
  }

  if (response.status === 401 && retry && tokens?.refresh_token) {
    if (await refreshTokens()) return request<T>(path, init, false)
  }
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  })
  const encoded = search.toString()
  return encoded ? `?${encoded}` : ''
}

export interface RegisterInput {
  email: string
  password: string
  full_name: string
  currency?: string
  locale?: string
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (input: RegisterInput) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(input) }),

  logout: (refreshToken: string) =>
    request<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    }),

  me: () => request<User>('/auth/me'),

  updateProfile: (patch: Partial<Pick<User, 'full_name' | 'currency' | 'locale'>>) =>
    request<User>('/users/me', { method: 'PATCH', body: JSON.stringify(patch) }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('/users/me/password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    }),

  accounts: {
    list: (params: { include_archived?: boolean; page_size?: number } = {}) =>
      request<Page<Account>>(`/accounts${query(params)}`),
    create: (payload: { name: string; type?: string; currency?: string; opening_balance?: number }) =>
      request<Account>('/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  },

  categories: {
    list: (params: { kind?: Kind; page_size?: number } = {}) =>
      request<Page<Category>>(`/categories${query(params)}`),
    create: (payload: { name: string; kind: Kind; color?: string }) =>
      request<Category>('/categories', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id: string, payload: { name?: string; kind?: Kind; color?: string }) =>
      request<Category>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: string) => request<void>(`/categories/${id}`, { method: 'DELETE' }),
  },

  transactions: {
    list: (filters: TransactionFilters = {}) =>
      request<Page<Transaction>>(`/transactions${query({ ...filters })}`),
    create: (payload: {
      account_id: string
      category_id?: string | null
      kind: Kind
      amount: number
      occurred_at?: string
      note?: string | null
    }) => request<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(payload) }),
    update: (
      id: string,
      payload: Partial<{
        account_id: string
        category_id: string | null
        kind: Kind
        amount: number
        occurred_at: string
        note: string | null
      }>,
    ) =>
      request<Transaction>(`/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => request<void>(`/transactions/${id}`, { method: 'DELETE' }),
  },

  budgets: {
    list: (period: string) => request<Budget[]>(`/budgets${query({ period })}`),
    create: (payload: { category_id: string; period: string; amount: number }) =>
      request<Budget>('/budgets', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id: string, payload: { amount: number }) =>
      request<Budget>(`/budgets/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: string) => request<void>(`/budgets/${id}`, { method: 'DELETE' }),
  },

  reports: {
    summary: (params: { date_from?: string; date_to?: string } = {}) =>
      request<Summary>(`/reports/summary${query(params)}`),
    byCategory: (params: { kind?: Kind; date_from?: string; date_to?: string } = {}) =>
      request<CategoryReport>(`/reports/by-category${query(params)}`),
    monthly: (params: { months?: number; end_period?: string } = {}) =>
      request<MonthlyReport>(`/reports/monthly${query(params)}`),
    budgets: (period: string) => request<BudgetStatus>(`/reports/budgets${query({ period })}`),
  },
}
