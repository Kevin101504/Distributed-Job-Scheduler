import { apiClient } from './client';
import type { ListResponse, Project } from '../types';

export interface CreateProjectPayload {
  organizationId: string;
  name: string;
  description?: string;
}

export async function listProjects(page = 1, limit = 50): Promise<ListResponse<Project>> {
  const response = await apiClient.get<{ data: Project[]; pagination: ListResponse<Project>['pagination'] }>(
    '/projects',
    { params: { page, limit } }
  );
  return { data: response.data.data, pagination: response.data.pagination };
}

export async function getProject(projectId: string): Promise<Project> {
  const response = await apiClient.get<{ data: { project: Project } }>(`/projects/${projectId}`);
  return response.data.data.project;
}

export async function createProject(payload: CreateProjectPayload): Promise<Project> {
  const response = await apiClient.post<{ data: { project: Project } }>('/projects', payload);
  return response.data.data.project;
}

export async function deleteProject(projectId: string): Promise<void> {
  await apiClient.delete(`/projects/${projectId}`);
}
