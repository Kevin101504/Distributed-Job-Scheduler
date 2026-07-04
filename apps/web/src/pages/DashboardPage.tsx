import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import GroupsIcon from '@mui/icons-material/Groups';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import SpeedIcon from '@mui/icons-material/Speed';
import { Grid } from '@mui/material';
import { ComparisonChart, TimeSeriesChart } from '../components/charts/TimeSeriesChart';
import { ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { useDashboardStats } from '../hooks/useDashboardStats';

export function DashboardPage() {
  const { stats, history, isLoading, error, refresh } = useDashboardStats();

  if (isLoading && !stats) {
    return <LoadingState message="Loading dashboard..." />;
  }

  if (error && !stats) {
    return <ErrorAlert message={error} onRetry={refresh} />;
  }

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
        title="Dashboard"
        subtitle="Real-time overview of workers, queues, and job throughput"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Active Workers"
            value={stats?.activeWorkers ?? 0}
            icon={<GroupsIcon />}
            accentColor="#22d3ee"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Running Jobs"
            value={stats?.runningJobs ?? 0}
            icon={<PlayCircleIcon />}
            accentColor="#22c55e"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Queued Jobs"
            value={stats?.queuedJobs ?? 0}
            icon={<HourglassEmptyIcon />}
            accentColor="#6366f1"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Failed Jobs"
            value={stats?.failedJobs ?? 0}
            icon={<ErrorIcon />}
            accentColor="#ef4444"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Completed Jobs"
            value={stats?.completedJobs ?? 0}
            icon={<CheckCircleIcon />}
            accentColor="#10b981"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 2 }}>
          <StatCard
            title="Queue Health"
            value={`${stats?.queueHealth ?? 0}%`}
            icon={<SpeedIcon />}
            accentColor="#f59e0b"
            subtitle="Healthy active queues"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TimeSeriesChart
            title="Jobs per Minute"
            subtitle="Throughput from polling snapshots"
            data={jobsPerMinuteData}
            color="#6366f1"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TimeSeriesChart
            title="Queue Length"
            subtitle="Total queued jobs across projects"
            data={queueLengthData}
            color="#22d3ee"
            type="area"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TimeSeriesChart
            title="Worker Utilization"
            subtitle="Running jobs vs active workers"
            data={utilizationData}
            color="#22c55e"
            type="bar"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <ComparisonChart
            title="Success vs Failure"
            subtitle="Cumulative completed vs failed jobs"
            data={comparisonData}
          />
        </Grid>
      </Grid>
    </>
  );
}
