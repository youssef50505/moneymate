import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useI18n } from '../i18n'
import type { MonthlyPoint } from '../api/types'
import { formatCurrency, formatMonth, formatMonthShort, formatNumber } from '../utils/format'

interface MonthlyChartProps {
  data: MonthlyPoint[]
  currency: string
}

export function MonthlyChart({ data, currency }: MonthlyChartProps) {
  const { t, lang } = useI18n()

  const series = data.map((point) => ({
    ...point,
    label: formatMonthShort(point.period, lang),
    fullLabel: formatMonth(point.period, lang),
  }))

  return (
    <div style={{ width: '100%', height: 300 }} dir="ltr">
      <ResponsiveContainer>
        <ComposedChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#eef2f7" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={{ stroke: '#e3e8f0' }}
            tickLine={false}
            interval={0}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
            width={64}
            tickFormatter={(value: number) => formatNumber(value, lang)}
          />
          <Tooltip
            labelFormatter={(_, payload) =>
              (payload?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ''
            }
            formatter={(value: number, name: string) => [
              formatCurrency(value, currency, lang),
              name,
            ]}
          />
          <Legend
            verticalAlign="top"
            align="right"
            height={28}
            formatter={(value) => <span style={{ fontSize: 12, color: '#64748b' }}>{value}</span>}
          />
          <Bar
            dataKey="income"
            name={t('dashboard.income')}
            fill="#34d399"
            radius={[6, 6, 0, 0]}
            maxBarSize={26}
          />
          <Bar
            dataKey="expense"
            name={t('dashboard.expense')}
            fill="#f87171"
            radius={[6, 6, 0, 0]}
            maxBarSize={26}
          />
          <Line
            type="monotone"
            dataKey="net"
            name={t('dashboard.net')}
            stroke="#4f46e5"
            strokeWidth={2}
            dot={{ r: 3, fill: '#4f46e5' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
