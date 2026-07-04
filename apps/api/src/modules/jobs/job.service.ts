import { JobStatus, JobType, Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';
import type {
  CreateBatchJobsInput,
  CreateDelayedJobInput,
  CreateImmediateJobInput,
  CreateRecurringJobInput,
  CreateScheduledJobInput,
  JobFiltersQuery
} from './job.validation.js';

dotenv.config({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  override: true
});

let prisma: PrismaClient | null = null;

function getPrisma(): PrismaClient {
  if (prisma) {
    return prisma;
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new ApiError(500, 'DATABASE_URL is not configured', 'config_error');
  }

  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl })
  });

  return prisma;
}

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'job', event, ...details }));
}

function isPrismaKnownError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
}

function normalizeJsonPayload(payload: unknown): Prisma.InputJsonValue {
  if (payload === null || payload === undefined) {
    throw new ApiError(400, 'payload is required', 'validation_error');
  }

  return payload as Prisma.InputJsonValue;
}

function optionalIsoDate(value: Date | undefined): Date {
  return value ?? new Date();
}

function toPriorityValue(value: number | undefined): number {
  return value ?? 0;
}

function assertQueueAccess(tx: Prisma.TransactionClient, userId: string, projectId: string, queueId: string) {
  return tx.queue.findFirst({
    where: {
      id: queueId,
      projectId,
      project: {
        createdByUserId: userId
      }
    },
    include: {
      retryPolicy: true,
      project: {
        select: {
          id: true,
          organizationId: true,
          createdByUserId: true
        }
      }
    }
  });
}

function withAliases<T extends { priority: number; scheduledAt: Date; workerId: string | null; attempts: number }>(job: T) {
  return {
    ...job,
    retryCount: job.attempts,
    scheduledTime: job.scheduledAt,
    workerAssignment: job.workerId,
    errorDetails: null
  };
}

async function ensureUniqueIdempotencyKey(tx: Prisma.TransactionClient, queueId: string, idempotencyKey?: string) {
  if (!idempotencyKey) {
    return;
  }

  const existing = await tx.job.findFirst({
    where: {
      queueId,
      idempotencyKey
    },
    select: { id: true }
  });

  if (existing) {
    throw new ApiError(409, 'A job with this idempotency key already exists in the queue', 'duplicate_idempotency_key');
  }
}

export interface JobListResult {
  data: unknown[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

async function createJobRecord(
  tx: Prisma.TransactionClient,
  queueId: string,
  input: {
    type: JobType;
    payload: unknown;
    priority?: number;
    scheduledAt?: Date;
    idempotencyKey?: string;
    scheduledJobId?: string | null;
  }
) {
  await ensureUniqueIdempotencyKey(tx, queueId, input.idempotencyKey);

  return tx.job.create({
    data: {
      queueId,
      type: input.type,
      payload: normalizeJsonPayload(input.payload),
      priority: toPriorityValue(input.priority),
      scheduledAt: input.scheduledAt ?? new Date(),
      idempotencyKey: input.idempotencyKey ?? null,
      scheduledJobId: input.scheduledJobId ?? null,
      status: input.type === JobType.IMMEDIATE || input.type === JobType.BATCH ? JobStatus.QUEUED : JobStatus.SCHEDULED
    },
    include: {
      queue: true,
      worker: true,
      scheduledJob: true,
      executions: {
        orderBy: { attemptNumber: 'asc' }
      },
      deadLetterEntry: true
    }
  });
}

export async function createImmediateJob(userId: string, projectId: string, queueId: string, input: CreateImmediateJobInput) {
  try {
    const job = await getPrisma().$transaction(async (tx) => {
      const queue = await assertQueueAccess(tx, userId, projectId, queueId);

      if (!queue) {
        throw new ApiError(404, 'Queue not found', 'queue_not_found');
      }

      return createJobRecord(tx, queueId, {
        type: JobType.IMMEDIATE,
        payload: input.payload,
        priority: input.priority,
        scheduledAt: new Date(),
        idempotencyKey: input.idempotencyKey
      });
    });

    logEvent('job.created', { jobId: job.id, queueId, projectId, userId, type: 'IMMEDIATE' });
    return withAliases(job);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Duplicate job detected', 'job_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'job', event: 'job.create_immediate_failed', userId, projectId, queueId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function createDelayedJob(userId: string, projectId: string, queueId: string, input: CreateDelayedJobInput) {
  const scheduledAt = new Date(Date.now() + input.delayMs);

  try {
    const job = await getPrisma().$transaction(async (tx) => {
      const queue = await assertQueueAccess(tx, userId, projectId, queueId);

      if (!queue) {
        throw new ApiError(404, 'Queue not found', 'queue_not_found');
      }

      return createJobRecord(tx, queueId, {
        type: JobType.DELAYED,
        payload: input.payload,
        priority: input.priority,
        scheduledAt,
        idempotencyKey: input.idempotencyKey
      });
    });

    logEvent('job.created', { jobId: job.id, queueId, projectId, userId, type: 'DELAYED' });
    return withAliases(job);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Duplicate job detected', 'job_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'job', event: 'job.create_delayed_failed', userId, projectId, queueId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function createScheduledJob(userId: string, projectId: string, queueId: string, input: CreateScheduledJobInput) {
  try {
    const job = await getPrisma().$transaction(async (tx) => {
      const queue = await assertQueueAccess(tx, userId, projectId, queueId);

      if (!queue) {
        throw new ApiError(404, 'Queue not found', 'queue_not_found');
      }

      const scheduledJob = await tx.scheduledJob.create({
        data: {
          queueId,
          name: input.name ?? 'scheduled-job',
          cronExpression: null,
          scheduledAt: input.scheduledAt,
          nextRunAt: input.scheduledAt,
          timezone: 'UTC',
          payload: normalizeJsonPayload(input.payload),
          enabled: true
        }
      });

      return createJobRecord(tx, queueId, {
        type: JobType.SCHEDULED,
        payload: input.payload,
        priority: input.priority,
        scheduledAt: input.scheduledAt,
        idempotencyKey: input.idempotencyKey,
        scheduledJobId: scheduledJob.id
      });
    });

    logEvent('job.created', { jobId: job.id, queueId, projectId, userId, type: 'SCHEDULED' });
    return withAliases(job);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Duplicate job detected', 'job_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'job', event: 'job.create_scheduled_failed', userId, projectId, queueId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function createRecurringJob(userId: string, projectId: string, queueId: string, input: CreateRecurringJobInput) {
  const nextRunAt = input.nextRunAt ?? new Date();

  try {
    const job = await getPrisma().$transaction(async (tx) => {
      const queue = await assertQueueAccess(tx, userId, projectId, queueId);

      if (!queue) {
        throw new ApiError(404, 'Queue not found', 'queue_not_found');
      }

      const scheduledJob = await tx.scheduledJob.create({
        data: {
          queueId,
          name: input.name ?? 'recurring-job',
          cronExpression: input.cronExpression,
          scheduledAt: nextRunAt,
          nextRunAt,
          timezone: input.timezone ?? 'UTC',
          payload: normalizeJsonPayload(input.payload),
          enabled: true
        }
      });

      return createJobRecord(tx, queueId, {
        type: JobType.RECURRING,
        payload: input.payload,
        priority: input.priority,
        scheduledAt: nextRunAt,
        idempotencyKey: input.idempotencyKey,
        scheduledJobId: scheduledJob.id
      });
    });

    logEvent('job.created', { jobId: job.id, queueId, projectId, userId, type: 'RECURRING' });
    return withAliases(job);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Duplicate job detected', 'job_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'job', event: 'job.create_recurring_failed', userId, projectId, queueId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function createBatchJobs(userId: string, projectId: string, queueId: string, input: CreateBatchJobsInput) {
  try {
    const jobs = await getPrisma().$transaction(async (tx) => {
      const queue = await assertQueueAccess(tx, userId, projectId, queueId);

      if (!queue) {
        throw new ApiError(404, 'Queue not found', 'queue_not_found');
      }

      const keys = input.jobs.map((job) => job.idempotencyKey).filter((key): key is string => Boolean(key));
      const duplicateKeys = keys.filter((key, index) => keys.indexOf(key) !== index);

      if (duplicateKeys.length > 0) {
        throw new ApiError(400, 'Duplicate idempotency keys within batch are not allowed', 'validation_error');
      }

      if (keys.length > 0) {
        const existing = await tx.job.findMany({
          where: {
            queueId,
            idempotencyKey: {
              in: keys
            }
          },
          select: { idempotencyKey: true }
        });

        if (existing.length > 0) {
          throw new ApiError(409, 'One or more idempotency keys already exist in the queue', 'duplicate_idempotency_key');
        }
      }

      const createdJobs = [] as Awaited<ReturnType<typeof createJobRecord>>[];

      for (const item of input.jobs) {
        createdJobs.push(
          await createJobRecord(tx, queueId, {
            type: JobType.BATCH,
            payload: item.payload,
            priority: item.priority,
            scheduledAt: new Date(),
            idempotencyKey: item.idempotencyKey
          })
        );
      }

      return createdJobs;
    });

    logEvent('job.batch_created', { queueId, projectId, userId, count: jobs.length });
    return jobs.map(withAliases);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Duplicate job detected', 'job_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'job', event: 'job.create_batch_failed', userId, projectId, queueId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function listJobs(userId: string, projectId: string, queueId: string, query: JobFiltersQuery) {
  const prismaClient = getPrisma();
  const skip = (query.page - 1) * query.limit;

  const queue = await prismaClient.queue.findFirst({
    where: {
      id: queueId,
      projectId,
      project: {
        createdByUserId: userId
      }
    },
    select: { id: true }
  });

  if (!queue) {
    throw new ApiError(404, 'Queue not found', 'queue_not_found');
  }

  const where: Prisma.JobWhereInput = {
    queueId,
    ...(query.status ? { status: query.status as JobStatus } : {}),
    ...(query.workerId ? { workerId: query.workerId } : {}),
    ...(query.type ? { type: query.type as JobType } : {}),
    ...(query.from || query.to
      ? {
          scheduledAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {})
          }
        }
      : {})
  };

  const [total, data] = await prismaClient.$transaction([
    prismaClient.job.count({ where }),
    prismaClient.job.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        queue: true,
        worker: true,
        scheduledJob: true,
        executions: {
          orderBy: { attemptNumber: 'asc' }
        },
        deadLetterEntry: true
      }
    })
  ]);

  return {
    data: data.map(withAliases),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit))
    }
  };
}

export async function getJobById(userId: string, projectId: string, queueId: string, jobId: string) {
  const job = await getPrisma().job.findFirst({
    where: {
      id: jobId,
      queueId,
      queue: {
        projectId,
        project: {
          createdByUserId: userId
        }
      }
    },
    include: {
      queue: true,
      worker: true,
      scheduledJob: true,
      executions: {
        include: {
          logs: true,
          worker: true
        },
        orderBy: { attemptNumber: 'asc' }
      },
      logs: true,
      deadLetterEntry: true
    }
  });

  if (!job) {
    throw new ApiError(404, 'Job not found', 'job_not_found');
  }

  return withAliases(job);
}

export async function cancelJob(userId: string, projectId: string, queueId: string, jobId: string) {
  const prismaClient = getPrisma();
  const terminalStatuses = new Set<JobStatus>([JobStatus.COMPLETED, JobStatus.CANCELLED, JobStatus.DEAD_LETTERED]);

  return prismaClient.$transaction(async (tx) => {
    const job = await tx.job.findFirst({
      where: {
        id: jobId,
        queueId,
        queue: {
          projectId,
          project: {
            createdByUserId: userId
          }
        }
      }
    });

    if (!job) {
      throw new ApiError(404, 'Job not found', 'job_not_found');
    }

    if (terminalStatuses.has(job.status)) {
      throw new ApiError(409, 'Job cannot be cancelled in its current state', 'invalid_job_state');
    }

    const updated = await tx.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.CANCELLED,
        workerId: null,
        claimedAt: null,
        claimExpiresAt: null,
        startedAt: null,
        failedAt: null,
        deadLetteredAt: null,
        lastErrorCode: null,
        lastErrorMessage: null
      },
      include: {
        queue: true,
        worker: true,
        scheduledJob: true,
        executions: {
          orderBy: { attemptNumber: 'asc' }
        },
        deadLetterEntry: true
      }
    });

    logEvent('job.cancelled', { jobId, queueId, projectId, userId });
    return withAliases(updated);
  });
}

export async function retryFailedJob(userId: string, projectId: string, queueId: string, jobId: string) {
  const prismaClient = getPrisma();
  const retryableStatuses = new Set<JobStatus>([JobStatus.FAILED, JobStatus.DEAD_LETTERED]);

  return prismaClient.$transaction(async (tx) => {
    const job = await tx.job.findFirst({
      where: {
        id: jobId,
        queueId,
        queue: {
          projectId,
          project: {
            createdByUserId: userId
          }
        }
      }
    });

    if (!job) {
      throw new ApiError(404, 'Job not found', 'job_not_found');
    }

    if (!retryableStatuses.has(job.status)) {
      throw new ApiError(409, 'Only failed or dead-lettered jobs can be retried', 'invalid_job_state');
    }

    const updated = await tx.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.QUEUED,
        attempts: {
          increment: 1
        },
        workerId: null,
        claimedAt: null,
        claimExpiresAt: null,
        startedAt: null,
        failedAt: null,
        deadLetteredAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        scheduledAt: new Date()
      },
      include: {
        queue: true,
        worker: true,
        scheduledJob: true,
        executions: {
          orderBy: { attemptNumber: 'asc' }
        },
        deadLetterEntry: true
      }
    });

    logEvent('job.retried', { jobId, queueId, projectId, userId });
    return withAliases(updated);
  });
}

export const jobService = {
  createImmediateJob,
  createDelayedJob,
  createScheduledJob,
  createRecurringJob,
  createBatchJobs,
  listJobs,
  getJobById,
  cancelJob,
  retryFailedJob
};
