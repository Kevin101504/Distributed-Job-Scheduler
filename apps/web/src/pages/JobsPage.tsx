import RefreshIcon from '@mui/icons-material/Refresh';
import ReplayIcon from '@mui/icons-material/Replay';
import StopIcon from '@mui/icons-material/Stop';
import {
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tooltip
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { cancelJob, listJobs, retryJob } from '../api/jobs';
import { listQueues } from '../api/queues';
import { getErrorMessage } from '../api/client';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { StatusChip } from '../components/common/StatusChip';
import { useProjectContext } from '../contexts/ProjectContext';
import type { Job, JobStatus, Queue } from '../types';

const STATUS_OPTIONS: Array<JobStatus | 'ALL'> = [
  'ALL',
  'QUEUED',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'DEAD_LETTERED'
];

export function JobsPage() {
  const { selectedProjectId, selectedProject } = useProjectContext();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'ALL'>('ALL');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQueues = useCallback(async () => {
    if (!selectedProjectId) {
      setQueues([]);
      setSelectedQueueId('');
      return;
    }

    try {
      const result = await listQueues(selectedProjectId);
      setQueues(result.data);
      setSelectedQueueId((current) => {
        if (current && result.data.some((q) => q.id === current)) {
          return current;
        }
        return result.data[0]?.id ?? '';
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load queues'));
    }
  }, [selectedProjectId]);

  const loadJobs = useCallback(async () => {
    if (!selectedProjectId || !selectedQueueId) {
      setJobs([]);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await listJobs(selectedProjectId, selectedQueueId, {
        limit: 100,
        status: statusFilter === 'ALL' ? undefined : statusFilter
      });
      setJobs(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load jobs'));
    } finally {
      setIsLoading(false);
    }
  }, [selectedProjectId, selectedQueueId, statusFilter]);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  async function handleCancel(jobId: string) {
    if (!selectedProjectId || !selectedQueueId) return;
    try {
      await cancelJob(selectedProjectId, selectedQueueId, jobId);
      await loadJobs();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel job'));
    }
  }

  async function handleRetry(jobId: string) {
    if (!selectedProjectId || !selectedQueueId) return;
    try {
      await retryJob(selectedProjectId, selectedQueueId, jobId);
      await loadJobs();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to retry job'));
    }
  }

  const columns: DataTableColumn<Job>[] = [
    { id: 'id', label: 'Job ID', render: (row) => row.id.slice(0, 8) },
    { id: 'type', label: 'Type', render: (row) => row.type },
    { id: 'status', label: 'Status', render: (row) => <StatusChip status={row.status} /> },
    { id: 'priority', label: 'Priority', render: (row) => row.priority },
    { id: 'attempts', label: 'Attempts', render: (row) => row.attempts },
    {
      id: 'worker',
      label: 'Worker',
      render: (row) => row.worker?.hostname ?? row.workerId?.slice(0, 8) ?? '—'
    },
    {
      id: 'created',
      label: 'Created',
      render: (row) => new Date(row.createdAt).toLocaleString()
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <>
          {row.status === 'FAILED' || row.status === 'DEAD_LETTERED' ? (
            <Tooltip title="Retry">
              <IconButton size="small" onClick={() => void handleRetry(row.id)}>
                <ReplayIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : null}
          {row.status === 'QUEUED' || row.status === 'RUNNING' || row.status === 'SCHEDULED' ? (
            <Tooltip title="Cancel">
              <IconButton size="small" color="warning" onClick={() => void handleCancel(row.id)}>
                <StopIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : null}
        </>
      )
    }
  ];

  if (!selectedProjectId) {
    return (
      <>
        <PageHeader title="Jobs" subtitle="Select a project to view jobs" />
        <EmptyState title="No project selected" description="Choose a project from the top bar." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Jobs"
        subtitle={selectedProject ? `Jobs in ${selectedProject.name}` : 'Queue jobs'}
        action={
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadJobs()}>
            Refresh
          </Button>
        }
      />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="queue-filter">Queue</InputLabel>
          <Select
            labelId="queue-filter"
            label="Queue"
            value={selectedQueueId}
            onChange={(e) => setSelectedQueueId(e.target.value)}
          >
            {queues.map((queue) => (
              <MenuItem key={queue.id} value={queue.id}>
                {queue.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="status-filter">Status</InputLabel>
          <Select
            labelId="status-filter"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as JobStatus | 'ALL')}
          >
            {STATUS_OPTIONS.map((status) => (
              <MenuItem key={status} value={status}>
                {status}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>

      {error ? <ErrorAlert message={error} onRetry={loadJobs} /> : null}
      {isLoading ? (
        <LoadingState message="Loading jobs..." />
      ) : !selectedQueueId ? (
        <EmptyState title="No queue available" description="Create a queue first to manage jobs." />
      ) : (
        <DataTable columns={columns} rows={jobs} getRowId={(row) => row.id} emptyMessage="No jobs found" />
      )}
    </>
  );
}
