import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { api, ApiError, getTokens, setTokens, type RegisterInput } from '../api/client'
import type { AuthResponse, User } from '../api/types'

type Status = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  user: User | null
  status: Status
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  saveProfile: (patch: Partial<Pick<User, 'full_name' | 'currency' | 'locale'>>) => Promise<User>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Status>('loading')

  const applySession = useCallback((session: AuthResponse) => {
    setTokens({ access_token: session.access_token, refresh_token: session.refresh_token })
    setUser(session.user)
    setStatus('authenticated')
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const current = await api.me()
      setUser(current)
      setStatus('authenticated')
    } catch (error) {
      if (error instanceof ApiError) {
        setTokens(null)
        setUser(null)
        setStatus('anonymous')
        return
      }
      throw error
    }
  }, [])

  useEffect(() => {
    if (!getTokens()) {
      setStatus('anonymous')
      return
    }
    void refreshUser()
  }, [refreshUser])

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await api.login(email, password)
      applySession(session)
    },
    [applySession],
  )

  const register = useCallback(
    async (input: RegisterInput) => {
      const session = await api.register(input)
      applySession(session)
    },
    [applySession],
  )

  const logout = useCallback(async () => {
    const current = getTokens()
    if (current?.refresh_token) {
      try {
        await api.logout(current.refresh_token)
      } catch {
        /* the local session is cleared either way */
      }
    }
    setTokens(null)
    setUser(null)
    setStatus('anonymous')
  }, [])

  const saveProfile = useCallback(
    async (patch: Partial<Pick<User, 'full_name' | 'currency' | 'locale'>>) => {
      const updated = await api.updateProfile(patch)
      setUser(updated)
      return updated
    },
    [],
  )

  const value = useMemo(
    () => ({ user, status, login, register, logout, saveProfile, refreshUser }),
    [user, status, login, register, logout, saveProfile, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
