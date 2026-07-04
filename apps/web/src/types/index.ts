export type JobStatus =
  | 'QUEUED'
  | 'SCHEDULED'
  | 'CLAIMED'
  | 'RUNNING'
  | 'RETRYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'DEAD_LETTERED'
  | 'CANCELLED';

export type JobType = 'IMMEDIATE' | 'DELAYED' | 'SCHEDULED' | 'RECURRING' | 'BATCH';

export type QueueStatus = 'ACTIVE' | 'PAUSED' | 'DISABLED';

export type WorkerStatus = 'ONLINE' | 'DRAINING' | 'OFFLINE' | 'UNHEALTHY';

export interface User {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
}

export interface AuthSession {
  user: User;
  tokens: AuthTokens;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Project {
  id: string;
  organizationId: string;
  createdByUserId: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Queue {
  id: string;
  projectId: string;
  name: string;
  status: QueueStatus;
  concurrencyLimit: number;
  priorityDefault: number;
  priority: number;
  pausedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueueStats {
  totalJobs: number;
  queuedJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  deadLetterJobs: number;
}

export interface Worker {
  id: string;
  workerKey: string;
  hostname: string;
  processId: number | null;
  version: string;
  status: WorkerStatus;
  maxConcurrency: number;
  activeJobs: number;
  lastSeenAt: string | null;
  drainingAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Job {
  id: string;
  queueId: string;
  workerId: string | null;
  type: JobType;
  status: JobStatus;
  priority: number;
  payload: unknown;
  attempts: number;
  scheduledAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  createdAt: string;
  updatedAt: string;
  worker?: Worker | null;
}

export interface DeadLetterEntry {
  id: string;
  jobId: string;
  queueId: string;
  workerId: string | null;
  reason: string;
  payloadSnapshot: unknown;
  attempts: number;
  failedAt: string;
  createdAt: string;
  updatedAt: string;
  job?: Job | null;
  queue?: Queue | null;
  worker?: Worker | null;
}

export interface DashboardStats {
  activeWorkers: number;
  runningJobs: number;
  queuedJobs: number;
  failedJobs: number;
  completedJobs: number;
  queueHealth: number;
}

export interface MetricsDataPoint {
  timestamp: string;
  label: string;
  jobsPerMinute: number;
  queueLength: number;
  workerUtilization: number;
  successCount: number;
  failureCount: number;
}

export interface ApiErrorResponse {
  error: {
    message: string;
    code: string;
    details?: unknown;
  };
}

export interface ListResponse<T> {
  data: T[];
  pagination: Pagination;
}
