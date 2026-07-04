import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { createQueue, deleteQueue, listQueues, pauseQueue, resumeQueue } from '../api/queues';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { StatusChip } from '../components/common/StatusChip';
import { useProjectContext } from '../contexts/ProjectContext';
import { getErrorMessage } from '../api/client';
import type { Queue } from '../types';

export function QueuesPage() {
  const { selectedProject, selectedProjectId } = useProjectContext();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [concurrencyLimit, setConcurrencyLimit] = useState('1');

  const loadQueues = useCallback(async () => {
    if (!selectedProjectId) {
      setQueues([]);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await listQueues(selectedProjectId);
      setQueues(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load queues'));
    } finally {
      setIsLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  async function handleCreate() {
    if (!selectedProjectId) return;
    try {
      await createQueue(selectedProjectId, {
        name,
        concurrencyLimit: Number(concurrencyLimit) || 1
      });
      setOpen(false);
      setName('');
      setConcurrencyLimit('1');
      await loadQueues();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create queue'));
    }
  }

  async function togglePause(queue: Queue) {
    if (!selectedProjectId) return;
    try {
      if (queue.status === 'PAUSED') {
        await resumeQueue(selectedProjectId, queue.id);
      } else {
        await pauseQueue(selectedProjectId, queue.id);
      }
      await loadQueues();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update queue'));
    }
  }

  async function handleDelete(queueId: string) {
    if (!selectedProjectId) return;
    try {
      await deleteQueue(selectedProjectId, queueId);
      await loadQueues();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete queue'));
    }
  }

  const columns: DataTableColumn<Queue>[] = [
    { id: 'name', label: 'Name', render: (row) => row.name },
    { id: 'status', label: 'Status', render: (row) => <StatusChip status={row.status} /> },
    { id: 'concurrency', label: 'Concurrency', render: (row) => row.concurrencyLimit },
    { id: 'priority', label: 'Default Priority', render: (row) => row.priorityDefault },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <>
          <Tooltip title={row.status === 'PAUSED' ? 'Resume' : 'Pause'}>
            <IconButton size="small" onClick={() => void togglePause(row)}>
              {row.status === 'PAUSED' ? <PlayArrowIcon fontSize="small" /> : <PauseIcon fontSize="small" />}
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

  if (!selectedProjectId) {
    return (
      <>
        <PageHeader title="Queues" subtitle="Select a project to manage queues" />
        <EmptyState title="No project selected" description="Choose a project from the top bar or create one first." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Queues"
        subtitle={selectedProject ? `Queues in ${selectedProject.name}` : 'Project queues'}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
            New Queue
          </Button>
        }
      />

      {error ? <ErrorAlert message={error} onRetry={loadQueues} /> : null}
      {isLoading ? (
        <LoadingState message="Loading queues..." />
      ) : (
        <DataTable columns={columns} rows={queues} getRowId={(row) => row.id} emptyMessage="No queues in this project" />
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Create Queue</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required fullWidth />
          <TextField
            label="Concurrency Limit"
            type="number"
            value={concurrencyLimit}
            onChange={(e) => setConcurrencyLimit(e.target.value)}
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreate()} disabled={!name}>
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
