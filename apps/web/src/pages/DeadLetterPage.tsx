import DeleteIcon from '@mui/icons-material/Delete';
import ReplayIcon from '@mui/icons-material/Replay';
import RefreshIcon from '@mui/icons-material/Refresh';
import { Button, IconButton, Tooltip } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { deleteDeadLetter, listDeadLetters, retryDeadLetter } from '../api/deadLetter';
import { getErrorMessage } from '../api/client';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import type { DeadLetterEntry } from '../types';

export function DeadLetterPage() {
  const [entries, setEntries] = useState<DeadLetterEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEntries = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await listDeadLetters(1, 100);
      setEntries(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dead letter queue'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleRetry(id: string) {
    try {
      await retryDeadLetter(id);
      await loadEntries();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to retry dead letter entry'));
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDeadLetter(id);
      await loadEntries();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete dead letter entry'));
    }
  }

  const columns: DataTableColumn<DeadLetterEntry>[] = [
    { id: 'job', label: 'Job ID', render: (row) => row.jobId.slice(0, 8) },
    { id: 'queue', label: 'Queue ID', render: (row) => row.queueId.slice(0, 8) },
    { id: 'reason', label: 'Reason', render: (row) => row.reason },
    { id: 'attempts', label: 'Attempts', render: (row) => row.attempts },
    {
      id: 'failedAt',
      label: 'Failed At',
      render: (row) => new Date(row.failedAt).toLocaleString()
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <>
          <Tooltip title="Retry">
            <IconButton size="small" onClick={() => void handleRetry(row.id)}>
              <ReplayIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" color="error" onClick={() => void handleDelete(row.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </>
      )
    }
  ];

  return (
    <>
      <PageHeader
        title="Dead Letter Queue"
        subtitle="Inspect and recover jobs that exceeded retry limits"
        action={
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void loadEntries()}>
            Refresh
          </Button>
        }
      />

      {error ? <ErrorAlert message={error} onRetry={loadEntries} /> : null}
      {isLoading ? (
        <LoadingState message="Loading dead letter entries..." />
      ) : entries.length === 0 ? (
        <EmptyState title="Dead letter queue is empty" description="Failed jobs moved here will show up in this list." />
      ) : (
        <DataTable columns={columns} rows={entries} getRowId={(row) => row.id} />
      )}
    </>
  );
}
