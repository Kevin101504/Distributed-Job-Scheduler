import { apiClient } from './client';
import type { Job, JobStatus, JobType, ListResponse } from '../types';

export interface JobFilters {
  page?: number;
  limit?: number;
  status?: JobStatus;
  workerId?: string;
  type?: JobType;
}

export async function listJobs(
  projectId: string,
  queueId: string,
  filters: JobFilters = {}
): Promise<ListResponse<Job>> {
  const response = await apiClient.get<{ data: Job[]; pagination: ListResponse<Job>['pagination'] }>(
    `/projects/${projectId}/queues/${queueId}/jobs`,
    { params: filters }
  );
  return { data: response.data.data, pagination: response.data.pagination };
}

export async function getJob(projectId: string, queueId: string, jobId: string): Promise<Job> {
  const response = await apiClient.get<{ data: { job: Job } }>(
    `/projects/${projectId}/queues/${queueId}/jobs/${jobId}`
  );
  return response.data.data.job;
}

export async function cancelJob(projectId: string, queueId: string, jobId: string): Promise<Job> {
  const response = await apiClient.post<{ data: { job: Job } }>(
    `/projects/${projectId}/queues/${queueId}/jobs/${jobId}/cancel`
  );
  return response.data.data.job;
}

export async function retryJob(projectId: string, queueId: string, jobId: string): Promise<Job> {
  const response = await apiClient.post<{ data: { job: Job } }>(
    `/projects/${projectId}/queues/${queueId}/jobs/${jobId}/retry`,
    {}
  );
  return response.data.data.job;
}

export async function createImmediateJob(
  projectId: string,
  queueId: string,
  payload: unknown,
  priority?: number
): Promise<Job> {
  const response = await apiClient.post<{ data: { job: Job } }>(
    `/projects/${projectId}/queues/${queueId}/jobs/immediate`,
    { payload, priority }
  );
  return response.data.data.job;
}
