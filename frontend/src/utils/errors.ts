import { ApiError } from '../api/client'
import type { TranslationKey } from '../i18n'

type Translate = (key: TranslationKey) => string

export function describeError(error: unknown, t: Translate): string {
  if (error instanceof ApiError) {
    if (error.code === 'network_error') return t('errors.network')
    if (error.code === 'validation_error') return t('errors.validation')
    if (error.message) return error.message
    if (error.status === 401) return t('errors.unauthorized')
    return t('errors.generic')
  }
  if (error instanceof Error && error.message) return error.message
  return t('errors.generic')
}
