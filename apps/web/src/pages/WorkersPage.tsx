import RefreshIcon from '@mui/icons-material/Refresh';
import { Box, Button, LinearProgress, Typography } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { listWorkers } from '../api/metrics';
import { getErrorMessage } from '../api/client';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { StatusChip } from '../components/common/StatusChip';
import type { Worker } from '../types';

export function WorkersPage() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWorkers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await listWorkers(1, 100);
      setWorkers(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load workers'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  const columns: DataTableColumn<Worker>[] = [
    { id: 'key', label: 'Worker Key', render: (row) => row.workerKey },
    { id: 'hostname', label: 'Hostname', render: (row) => row.hostname },
    { id: 'status', label: 'Status', render: (row) => <StatusChip status={row.status} /> },
    {
      id: 'utilization',
      label: 'Utilization',
      minWidth: 160,
      render: (row) => {
        const pct = row.maxConcurrency > 0 ? Math.round((row.activeJobs / row.maxConcurrency) * 100) : 0;
        return (
          <Box sx={{ minWidth: 120 }}>
            <Typography variant="caption" color="text.secondary">
              {row.activeJobs}/{row.maxConcurrency} ({pct}%)
            </Typography>
            <LinearProgress variant="determinate" value={pct} sx={{ mt: 0.5, height: 6, borderRadius: 1 }} />
          </Box>
        );
      }
    },
    { id: 'version', label: 'Version', render: (row) => row.version },
    {
      id: 'lastSeen',
      label: 'Last Seen',
      render: (row) => (row.lastSeenAt ? new Date(row.lastSeenAt).toLocaleString() : '—')
    }
  ];

  return (
    <>
      <PageHeader
        title="Workers"
        subtitle="Monitor worker health, concurrency, and utilization"
        action={
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadWorkers()}>
            Refresh
          </Button>
        }
      />

      {error ? <ErrorAlert message={error} onRetry={loadWorkers} /> : null}
      {isLoading ? (
        <LoadingState message="Loading workers..." />
      ) : workers.length === 0 ? (
        <EmptyState
          title="No workers registered"
          description="Workers appear here once they connect to the scheduler API."
        />
      ) : (
        <DataTable columns={columns} rows={workers} getRowId={(row) => row.id} />
      )}
    </>
  );
}
