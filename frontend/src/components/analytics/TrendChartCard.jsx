import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, EmptyState, Skeleton } from '../common';

/**
 * Time-series verdict trend chart powered by Recharts.
 */
export default function TrendChartCard({
  data = [],
  isSimulated = false,
  loading = false,
  error = null,
}) {
  return (
    <Card
      title="7-Day Verdict Trend"
      subtitle={
        isSimulated
          ? 'Simulated illustrative series — not live threat telemetry'
          : 'Scan outcomes aggregated by backend gateway'
      }
      action={isSimulated ? <Badge variant="warn">Simulated</Badge> : null}
    >
      {loading ? (
        <Skeleton variant="rect" height="16rem" />
      ) : error ? (
        <EmptyState
          title="Trend telemetry unavailable"
          description={error}
        />
      ) : !Array.isArray(data) || data.length === 0 ? (
        <EmptyState
          title="No trend data yet"
          description="Submit scans to populate verdict trend metrics."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid stroke="#243047" strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                stroke="#94a3b8"
                fontSize={12}
                tickLine={false}
              />
              <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111827',
                  borderColor: '#243047',
                  borderRadius: '0.5rem',
                  color: '#f1f5f9',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="safe"
                name="Safe"
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.18}
              />
              <Area
                type="monotone"
                dataKey="suspicious"
                name="Suspicious"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.18}
              />
              <Area
                type="monotone"
                dataKey="phishing"
                name="Phishing"
                stroke="#ef4444"
                fill="#ef4444"
                fillOpacity={0.22}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
