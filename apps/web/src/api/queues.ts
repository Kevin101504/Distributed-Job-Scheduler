import { apiClient } from './client';
import type { ListResponse, Queue, QueueStats } from '../types';

export interface CreateQueuePayload {
  name: string;
  concurrencyLimit?: number;
  priorityDefault?: number;
}

export async function listQueues(projectId: string, page = 1, limit = 50): Promise<ListResponse<Queue>> {
  const response = await apiClient.get<{ data: Queue[]; pagination: ListResponse<Queue>['pagination'] }>(
    `/projects/${projectId}/queues`,
    { params: { page, limit } }
  );
  return { data: response.data.data, pagination: response.data.pagination };
}

export async function getQueue(projectId: string, queueId: string): Promise<Queue> {
  const response = await apiClient.get<{ data: { queue: Queue } }>(
    `/projects/${projectId}/queues/${queueId}`
  );
  return response.data.data.queue;
}

export async function getQueueStats(projectId: string, queueId: string): Promise<QueueStats> {
  const response = await apiClient.get<{ data: { stats: QueueStats } }>(
    `/projects/${projectId}/queues/${queueId}/stats`
  );
  return response.data.data.stats;
}

export async function createQueue(projectId: string, payload: CreateQueuePayload): Promise<Queue> {
  const response = await apiClient.post<{ data: { queue: Queue } }>(
    `/projects/${projectId}/queues`,
    payload
  );
  return response.data.data.queue;
}

export async function pauseQueue(projectId: string, queueId: string): Promise<Queue> {
  const response = await apiClient.post<{ data: { queue: Queue } }>(
    `/projects/${projectId}/queues/${queueId}/pause`
  );
  return response.data.data.queue;
}

export async function resumeQueue(projectId: string, queueId: string): Promise<Queue> {
  const response = await apiClient.post<{ data: { queue: Queue } }>(
    `/projects/${projectId}/queues/${queueId}/resume`
  );
  return response.data.data.queue;
}

export async function deleteQueue(projectId: string, queueId: string): Promise<void> {
  await apiClient.delete(`/projects/${projectId}/queues/${queueId}`);
}
