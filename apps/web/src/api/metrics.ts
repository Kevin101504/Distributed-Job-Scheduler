import { apiClient } from './client';
import { listProjects } from './projects';
import { getQueueStats, listQueues } from './queues';
import type { DashboardStats, ListResponse, MetricsDataPoint, Worker } from '../types';

export async function listWorkers(page = 1, limit = 50): Promise<ListResponse<Worker>> {
  try {
    const response = await apiClient.get<{ data: Worker[]; pagination: ListResponse<Worker>['pagination'] }>(
      '/workers',
      { params: { page, limit } }
    );
    return { data: response.data.data, pagination: response.data.pagination };
  } catch {
    return {
      data: [],
      pagination: { page, limit, total: 0, totalPages: 0 }
    };
  }
}

export async function aggregateDashboardStats(): Promise<DashboardStats> {
  const projects = await listProjects(1, 100);
  let runningJobs = 0;
  let queuedJobs = 0;
  let failedJobs = 0;
  let completedJobs = 0;
  let healthyQueues = 0;
  let totalQueues = 0;

  for (const project of projects.data) {
    const queues = await listQueues(project.id, 1, 100);

    for (const queue of queues.data) {
      totalQueues += 1;
      const stats = await getQueueStats(project.id, queue.id);
      runningJobs += stats.runningJobs;
      queuedJobs += stats.queuedJobs;
      failedJobs += stats.failedJobs;
      completedJobs += stats.completedJobs;

      if (queue.status === 'ACTIVE' && stats.failedJobs / Math.max(stats.totalJobs, 1) < 0.2) {
        healthyQueues += 1;
      }
    }
  }

  const workers = await listWorkers(1, 100);
  const activeWorkers = workers.data.filter((w) => w.status === 'ONLINE' || w.status === 'DRAINING').length;

  return {
    activeWorkers,
    runningJobs,
    queuedJobs,
    failedJobs,
    completedJobs,
    queueHealth: totalQueues > 0 ? Math.round((healthyQueues / totalQueues) * 100) : 100
  };
}

export function buildMetricsPoint(stats: DashboardStats, previous?: MetricsDataPoint): MetricsDataPoint {
  const now = new Date();
  const label = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const jobsDelta = previous
    ? stats.completedJobs + stats.failedJobs - (previous.successCount + previous.failureCount)
    : 0;

  const maxWorkers = Math.max(stats.activeWorkers, 1);

  return {
    timestamp: now.toISOString(),
    label,
    jobsPerMinute: Math.max(0, jobsDelta),
    queueLength: stats.queuedJobs,
    workerUtilization: Math.min(100, Math.round((stats.runningJobs / maxWorkers) * 100)),
    successCount: stats.completedJobs,
    failureCount: stats.failedJobs
  };
}

export async function fetchMetricsSnapshot(previous?: MetricsDataPoint): Promise<MetricsDataPoint> {
  const stats = await aggregateDashboardStats();
  return buildMetricsPoint(stats, previous);
}
