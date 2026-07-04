import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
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
import { useCallback, useState } from 'react';
import { createProject, deleteProject } from '../api/projects';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import { ErrorAlert, LoadingState } from '../components/common/Feedback';
import { PageHeader } from '../components/common/PageHeader';
import { useProjectContext } from '../contexts/ProjectContext';
import { getErrorMessage } from '../api/client';
import type { Project } from '../types';

export function ProjectsPage() {
  const { projects, isLoading, refreshProjects } = useProjectContext();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = useCallback(async () => {
    setSubmitting(true);
    setError(null);
    try {
      await createProject({ organizationId, name, description: description || undefined });
      setOpen(false);
      setName('');
      setDescription('');
      setOrganizationId('');
      await refreshProjects();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create project'));
    } finally {
      setSubmitting(false);
    }
  }, [organizationId, name, description, refreshProjects]);

  const handleDelete = useCallback(
    async (projectId: string) => {
      try {
        await deleteProject(projectId);
        await refreshProjects();
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to delete project'));
      }
    },
    [refreshProjects]
  );

  const columns: DataTableColumn<Project>[] = [
    { id: 'name', label: 'Name', render: (row) => row.name },
    { id: 'slug', label: 'Slug', render: (row) => row.slug },
    {
      id: 'description',
      label: 'Description',
      render: (row) => row.description ?? '—'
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
        <Tooltip title="Delete project">
          <IconButton size="small" color="error" onClick={() => void handleDelete(row.id)}>
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )
    }
  ];

  if (isLoading) {
    return <LoadingState message="Loading projects..." />;
  }

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Manage scheduler projects and their queues"
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
            New Project
          </Button>
        }
      />

      {error ? <ErrorAlert message={error} /> : null}

      <DataTable columns={columns} rows={projects} getRowId={(row) => row.id} emptyMessage="No projects yet" />

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Create Project</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <TextField
            label="Organization ID"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            required
            fullWidth
          />
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required fullWidth />
          <TextField
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            multiline
            rows={3}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreate()} disabled={submitting || !name || !organizationId}>
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
