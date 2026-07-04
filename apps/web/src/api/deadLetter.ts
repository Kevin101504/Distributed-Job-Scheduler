import { apiClient } from './client';
import type { DeadLetterEntry, ListResponse } from '../types';

export async function listDeadLetters(page = 1, limit = 50): Promise<ListResponse<DeadLetterEntry>> {
  const response = await apiClient.get<{
    data: DeadLetterEntry[];
    pagination: ListResponse<DeadLetterEntry>['pagination'];
  }>('/dead-letter', { params: { page, limit } });
  return { data: response.data.data, pagination: response.data.pagination };
}

export async function retryDeadLetter(deadLetterId: string): Promise<unknown> {
  const response = await apiClient.post<{ data: unknown }>(`/dead-letter/${deadLetterId}/retry`);
  return response.data.data;
}

export async function deleteDeadLetter(deadLetterId: string): Promise<void> {
  await apiClient.delete(`/dead-letter/${deadLetterId}`);
}
