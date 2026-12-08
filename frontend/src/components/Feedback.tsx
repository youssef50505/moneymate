import { useI18n } from '../i18n'

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className="loading-block" role="status">
      <span className="spinner" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="alert alert--error" role="alert">
      {message}
      {onRetry ? (
        <>
          {' '}
          <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
            {t('common.retry')}
          </button>
        </>
      ) : null}
    </div>
  )
}

export function SuccessAlert({ message }: { message: string }) {
  return (
    <div className="alert alert--success" role="status">
      {message}
    </div>
  )
}
