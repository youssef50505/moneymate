export type Kind = 'income' | 'expense'
export type AccountType = 'cash' | 'bank' | 'card' | 'savings' | 'wallet'

export interface User {
  id: string
  email: string
  full_name: string
  currency: string
  locale: string
  is_active: boolean
  created_at: string
}

export interface AuthResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  user: User
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface Account {
  id: string
  name: string
  type: AccountType
  currency: string
  opening_balance: number
  balance: number
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  kind: Kind
  color: string
  created_at: string
  updated_at: string
}

export interface CategoryBrief {
  id: string
  name: string
  color: string
}

export interface AccountBrief {
  id: string
  name: string
  type: AccountType
  currency: string
}

export interface Transaction {
  id: string
  kind: Kind
  amount: number
  occurred_at: string
  note: string | null
  account: AccountBrief
  category: CategoryBrief | null
  created_at: string
  updated_at: string
}

export interface Budget {
  id: string
  period: string
  amount: number
  spent: number
  remaining: number
  usage_percent: number
  is_over: boolean
  category: CategoryBrief
  created_at: string
  updated_at: string
}

export interface Summary {
  date_from: string | null
  date_to: string | null
  income: number
  expense: number
  net: number
  transaction_count: number
  accounts_balance: number
  currency: string
}

export interface CategoryReportItem {
  category_id: string | null
  category_name: string
  color: string
  total: number
  share: number
  transaction_count: number
}

export interface CategoryReport {
  kind: Kind
  total: number
  items: CategoryReportItem[]
}

export interface MonthlyPoint {
  period: string
  income: number
  expense: number
  net: number
}

export interface MonthlyReport {
  months: MonthlyPoint[]
}

export interface BudgetStatusItem {
  budget_id: string
  category_id: string
  category_name: string
  color: string
  amount: number
  spent: number
  remaining: number
  usage_percent: number
  is_over: boolean
}

export interface BudgetStatus {
  period: string
  total_budget: number
  total_spent: number
  items: BudgetStatusItem[]
}

export interface TransactionFilters {
  kind?: Kind | ''
  account_id?: string
  category_id?: string
  date_from?: string
  date_to?: string
  search?: string
  page?: number
  page_size?: number
}
