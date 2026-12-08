import { useI18n } from '../i18n'

interface PaginationProps {
  page: number
  pages: number
  total: number
  onChange: (page: number) => void
}

export function Pagination({ page, pages, total, onChange }: PaginationProps) {
  const { t } = useI18n()
  if (pages <= 1) {
    return (
      <div className="pagination">
        <span>
          {t('common.total')}: {total}
        </span>
      </div>
    )
  }

  return (
    <div className="pagination">
      <span>
        {t('common.page')} {page} {t('common.of')} {pages} — {t('common.total')}: {total}
      </span>
      <div className="pagination-actions">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
        >
          {t('common.prev')}
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => onChange(page + 1)}
          disabled={page >= pages}
        >
          {t('common.next')}
        </button>
      </div>
    </div>
  )
}
