type Variant = 'income' | 'expense' | 'net' | 'balance'

interface StatCardProps {
  label: string
  value: string
  meta?: string
  variant: Variant
}

export function StatCard({ label, value, meta, variant }: StatCardProps) {
  return (
    <section className={`card stat stat--${variant}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {meta ? <div className="stat-meta">{meta}</div> : null}
    </section>
  )
}
