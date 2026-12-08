import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

import { useI18n } from '../i18n'
import type { CategoryReportItem } from '../api/types'
import { formatCurrency } from '../utils/format'

interface CategoryChartProps {
  items: CategoryReportItem[]
  currency: string
}

const FALLBACK_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6']

export function CategoryChart({ items, currency }: CategoryChartProps) {
  const { t, lang } = useI18n()

  if (items.length === 0) {
    return <div className="empty">{t('common.noData')}</div>
  }

  const data = items.slice(0, 7).map((item, index) => ({
    name: item.category_name,
    value: item.total,
    color: item.color || FALLBACK_COLORS[index % FALLBACK_COLORS.length],
  }))

  return (
    <div className="grid grid-2" style={{ alignItems: 'center', gap: 8 }}>
      <div style={{ width: '100%', height: 240 }} dir="ltr">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={92}
              paddingAngle={2}
              stroke="#fff"
              strokeWidth={2}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => formatCurrency(value, currency, lang)}
              contentStyle={{ direction: 'rtl' }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {data.map((entry) => (
          <li
            key={entry.name}
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}
          >
            <span className="dot" style={{ background: entry.color }} />
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {entry.name}
            </span>
            <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {formatCurrency(entry.value, currency, lang)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
