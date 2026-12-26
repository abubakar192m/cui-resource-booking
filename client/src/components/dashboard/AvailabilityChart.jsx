import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '@/context/ThemeContext';

export function AvailabilityChart({ data = [] }) {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const axis = dark ? '#94a3b8' : '#64748b';
  const grid = dark ? '#1e293b' : '#e2e8f0';

  return (
    <div
      className="h-72 w-full"
      role="img"
      aria-label="Bar chart of available versus on-loan units per item"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barSize={22}>
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis
            dataKey="name"
            tick={{ fill: axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            interval={0}
            tickFormatter={(v) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: axis, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: dark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
            contentStyle={{
              borderRadius: 12,
              border: `1px solid ${grid}`,
              background: dark ? '#0f172a' : '#fff',
              color: dark ? '#e2e8f0' : '#0f172a',
              fontSize: 12,
            }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="available" name="Available" stackId="units" fill="#10b981" />
          <Bar
            dataKey="onLoan"
            name="On loan"
            stackId="units"
            fill="#2563EB"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
