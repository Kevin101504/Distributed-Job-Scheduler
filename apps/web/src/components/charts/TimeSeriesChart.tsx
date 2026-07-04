import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ChartCard, ChartEmpty } from './ChartCard';

const chartColors = {
  primary: '#6366f1',
  secondary: '#22d3ee',
  success: '#22c55e',
  error: '#ef4444',
  muted: 'rgba(255,255,255,0.08)'
};

interface TimeSeriesChartProps {
  title: string;
  subtitle?: string;
  data: Array<{ label: string; value: number }>;
  color?: string;
  type?: 'line' | 'area' | 'bar';
  dataKey?: string;
}

export function TimeSeriesChart({
  title,
  subtitle,
  data,
  color = chartColors.primary,
  type = 'line',
  dataKey = 'value'
}: TimeSeriesChartProps) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? (
        <ChartEmpty />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          {type === 'area' ? (
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartColors.muted} />
              <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#161b22', border: '1px solid rgba(255,255,255,0.1)' }} />
              <Area type="monotone" dataKey={dataKey} stroke={color} fill={`${color}33`} strokeWidth={2} />
            </AreaChart>
          ) : type === 'bar' ? (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartColors.muted} />
              <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#161b22', border: '1px solid rgba(255,255,255,0.1)' }} />
              <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} />
            </BarChart>
          ) : (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartColors.muted} />
              <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#161b22', border: '1px solid rgba(255,255,255,0.1)' }} />
              <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

interface ComparisonChartProps {
  title: string;
  subtitle?: string;
  data: Array<{ label: string; success: number; failure: number }>;
}

export function ComparisonChart({ title, subtitle, data }: ComparisonChartProps) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? (
        <ChartEmpty />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke={chartColors.muted} />
            <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <Tooltip contentStyle={{ background: '#161b22', border: '1px solid rgba(255,255,255,0.1)' }} />
            <Legend />
            <Bar dataKey="success" name="Success" fill={chartColors.success} radius={[4, 4, 0, 0]} />
            <Bar dataKey="failure" name="Failure" fill={chartColors.error} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export { chartColors };
