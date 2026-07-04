import { Grid } from '@mui/material';
import { ComparisonChart, TimeSeriesChart } from '../components/charts/TimeSeriesChart';
import { ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { useDashboardStats } from '../hooks/useDashboardStats';
import SpeedIcon from '@mui/icons-material/Speed';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import WorkIcon from '@mui/icons-material/Work';

export function MetricsPage() {
  const { stats, history, isLoading, error, refresh } = useDashboardStats(5_000);

  if (isLoading && !stats) {
    return <LoadingState message="Loading metrics..." />;
  }

  if (error && !stats) {
    return <ErrorAlert message={error} onRetry={refresh} />;
  }

  const latest = history[history.length - 1];
  const jobsPerMinuteData = history.map((point) => ({ label: point.label, value: point.jobsPerMinute }));
  const queueLengthData = history.map((point) => ({ label: point.label, value: point.queueLength }));
  const utilizationData = history.map((point) => ({ label: point.label, value: point.workerUtilization }));
  const comparisonData = history.map((point) => ({
    label: point.label,
    success: point.successCount,
    failure: point.failureCount
  }));

  return (
    <>
      <PageHeader
        title="Metrics"
        subtitle="Detailed throughput, queue depth, and reliability metrics"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard
            title="Current Throughput"
            value={latest?.jobsPerMinute ?? 0}
            subtitle="Jobs per minute (latest snapshot)"
            icon={<TrendingUpIcon />}
            accentColor="#6366f1"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard
            title="Queue Depth"
            value={latest?.queueLength ?? 0}
            subtitle="Total queued jobs"
            icon={<WorkIcon />}
            accentColor="#22d3ee"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard
            title="Worker Utilization"
            value={`${latest?.workerUtilization ?? 0}%`}
            subtitle="Running jobs vs active workers"
            icon={<SpeedIcon />}
            accentColor="#22c55e"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <TimeSeriesChart title="Jobs per Minute" data={jobsPerMinuteData} color="#6366f1" />
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <TimeSeriesChart title="Queue Length" data={queueLengthData} color="#22d3ee" type="area" />
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <TimeSeriesChart title="Worker Utilization" data={utilizationData} color="#22c55e" type="bar" />
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <ComparisonChart title="Success vs Failure" data={comparisonData} />
        </Grid>
      </Grid>
    </>
  );
}
