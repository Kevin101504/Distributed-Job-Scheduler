import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { listProjects } from '../api/projects';
import type { Project } from '../types';

interface ProjectContextValue {
  projects: Project[];
  selectedProject: Project | null;
  selectedProjectId: string | null;
  isLoading: boolean;
  setSelectedProjectId: (projectId: string | null) => void;
  refreshProjects: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);
const STORAGE_KEY = 'scheduler_selected_project';

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(
    () => localStorage.getItem(STORAGE_KEY)
  );
  const [isLoading, setIsLoading] = useState(true);

  const refreshProjects = useCallback(async () => {
    const result = await listProjects();
    setProjects(result.data);

    if (result.data.length === 0) {
      setSelectedProjectIdState(null);
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    const storedId = localStorage.getItem(STORAGE_KEY);
    const validStored = storedId && result.data.some((p) => p.id === storedId);
    if (!validStored) {
      setSelectedProjectIdState(result.data[0].id);
      localStorage.setItem(STORAGE_KEY, result.data[0].id);
    }
  }, []);

  useEffect(() => {
    refreshProjects()
      .catch(() => setProjects([]))
      .finally(() => setIsLoading(false));
  }, [refreshProjects]);

  const setSelectedProjectId = useCallback((projectId: string | null) => {
    setSelectedProjectIdState(projectId);
    if (projectId) {
      localStorage.setItem(STORAGE_KEY, projectId);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const value = useMemo(
    () => ({
      projects,
      selectedProject,
      selectedProjectId,
      isLoading,
      setSelectedProjectId,
      refreshProjects
    }),
    [projects, selectedProject, selectedProjectId, isLoading, setSelectedProjectId, refreshProjects]
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjectContext(): ProjectContextValue {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjectContext must be used within ProjectProvider');
  }
  return context;
}
