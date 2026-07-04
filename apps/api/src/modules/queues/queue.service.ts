import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';
import type { CreateQueueInput, QueueListQuery, UpdateQueueInput } from './queue.validation.js';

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
  console.info(JSON.stringify({ level: 'info', scope: 'queue', event, ...details }));
}

function isPrismaKnownError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
}

function normalizeName(name: string): string {
  return name.trim();
}

function withPriorityAlias<T extends { priorityDefault: number }>(queue: T): T & { priority: number } {
  return {
    ...queue,
    priority: queue.priorityDefault
  };
}

function mapRetryPolicyInput(input: CreateQueueInput['retryPolicy'] | UpdateQueueInput['retryPolicy']) {
  if (!input) {
    return undefined;
  }

  return {
    strategy: input.strategy,
    maxAttempts: input.maxAttempts,
    initialDelayMs: input.initialDelayMs,
    maxDelayMs: input.maxDelayMs,
    backoffMultiplier: input.backoffMultiplier,
    jitterPercent: input.jitterPercent
  };
}

export interface QueueStats {
  totalJobs: number;
  queuedJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  deadLetterJobs: number;
}

export async function createQueue(userId: string, projectId: string, input: CreateQueueInput) {
  const name = normalizeName(input.name);
  const resolvedPriorityDefault = input.priorityDefault ?? input.priority ?? 0;

  try {
    const queue = await getPrisma().$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: {
          id: projectId,
          createdByUserId: userId
        },
        select: { id: true, organizationId: true }
      });

      if (!project) {
        throw new ApiError(404, 'Project not found', 'project_not_found');
      }

      const duplicate = await tx.queue.findFirst({
        where: {
          projectId,
          name: {
            equals: name,
            mode: 'insensitive'
          }
        },
        select: { id: true }
      });

      if (duplicate) {
        throw new ApiError(409, 'A queue with this name already exists in the project', 'duplicate_queue_name');
      }

      return tx.queue.create({
        data: {
          projectId,
          name,
          status: input.status ?? 'ACTIVE',
          concurrencyLimit: input.concurrencyLimit ?? 1,
          priorityDefault: resolvedPriorityDefault,
          retryPolicy: input.retryPolicy
            ? {
                create: mapRetryPolicyInput(input.retryPolicy)
              }
            : undefined
        },
        include: {
          project: true,
          retryPolicy: true,
          _count: {
            select: {
              jobs: true,
              scheduledJobs: true,
              deadLetterEntries: true
            }
          }
        }
      });
    });

    logEvent('queue.created', { queueId: queue.id, projectId, userId });

    return withPriorityAlias(queue);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Queue conflict detected', 'queue_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'queue', event: 'queue.create_failed', userId, projectId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function getQueues(userId: string, projectId: string, query: QueueListQuery) {
  const prismaClient = getPrisma();
  const skip = (query.page - 1) * query.limit;

  const project = await prismaClient.project.findFirst({
    where: {
      id: projectId,
      createdByUserId: userId
    },
    select: { id: true }
  });

  if (!project) {
    throw new ApiError(404, 'Project not found', 'project_not_found');
  }

  const where: Prisma.QueueWhereInput = {
    projectId,
    ...(query.search
      ? {
          name: {
            contains: query.search,
            mode: 'insensitive'
          }
        }
      : {})
  };

  const [total, data] = await prismaClient.$transaction([
    prismaClient.queue.count({ where }),
    prismaClient.queue.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        project: true,
        retryPolicy: true,
        _count: {
          select: {
            jobs: true,
            scheduledJobs: true,
            deadLetterEntries: true
          }
        }
      }
    })
  ]);

  return {
    data: data.map(withPriorityAlias),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit))
    }
  };
}

export async function getQueueById(userId: string, projectId: string, queueId: string) {
  const queue = await getPrisma().queue.findFirst({
    where: {
      id: queueId,
      projectId,
      project: {
        createdByUserId: userId
      }
    },
    include: {
      project: true,
      retryPolicy: true,
      _count: {
        select: {
          jobs: true,
          scheduledJobs: true,
          deadLetterEntries: true
        }
      }
    }
  });

  if (!queue) {
    throw new ApiError(404, 'Queue not found', 'queue_not_found');
  }

  return withPriorityAlias(queue);
}

export async function updateQueue(userId: string, projectId: string, queueId: string, input: UpdateQueueInput) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.queue.findFirst({
      where: {
        id: queueId,
        projectId,
        project: {
          createdByUserId: userId
        }
      },
      include: {
        retryPolicy: true
      }
    });

    if (!existing) {
      throw new ApiError(404, 'Queue not found', 'queue_not_found');
    }

    if (input.name) {
      const duplicate = await tx.queue.findFirst({
        where: {
          id: { not: queueId },
          projectId,
          name: {
            equals: input.name,
            mode: 'insensitive'
          }
        },
        select: { id: true }
      });

      if (duplicate) {
        throw new ApiError(409, 'A queue with this name already exists in the project', 'duplicate_queue_name');
      }
    }

    const resolvedPriorityDefault = input.priorityDefault ?? input.priority;

    const updated = await tx.queue.update({
      where: { id: queueId },
      data: {
        ...(input.name ? { name: normalizeName(input.name) } : {}),
        ...(input.status ? { status: input.status, pausedAt: input.status === 'PAUSED' ? new Date() : null } : {}),
        ...(input.concurrencyLimit !== undefined ? { concurrencyLimit: input.concurrencyLimit } : {}),
        ...(resolvedPriorityDefault !== undefined ? { priorityDefault: resolvedPriorityDefault } : {}),
        ...(input.retryPolicy !== undefined
          ? input.retryPolicy === null
            ? {
                retryPolicy: {
                  delete: true
                }
              }
            : existing.retryPolicy
              ? {
                  retryPolicy: {
                    update: mapRetryPolicyInput(input.retryPolicy)
                  }
                }
              : {
                  retryPolicy: {
                    create: mapRetryPolicyInput(input.retryPolicy)
                  }
                }
          : {})
      },
      include: {
        project: true,
        retryPolicy: true,
        _count: {
          select: {
            jobs: true,
            scheduledJobs: true,
            deadLetterEntries: true
          }
        }
      }
    });

    logEvent('queue.updated', { queueId, userId, projectId });

    return withPriorityAlias(updated);
  });
}

export async function deleteQueue(userId: string, projectId: string, queueId: string) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.queue.findFirst({
      where: {
        id: queueId,
        projectId,
        project: {
          createdByUserId: userId
        }
      },
      select: { id: true }
    });

    if (!existing) {
      throw new ApiError(404, 'Queue not found', 'queue_not_found');
    }

    await tx.queue.delete({ where: { id: queueId } });

    logEvent('queue.deleted', { queueId, userId, projectId });

    return { deleted: true };
  });
}

export async function pauseQueue(userId: string, projectId: string, queueId: string) {
  const existingQueue = await getPrisma().queue.findFirst({
    where: {
      id: queueId,
      projectId,
      project: {
        createdByUserId: userId
      }
    }
  });

  if (!existingQueue) {
    throw new ApiError(404, 'Queue not found', 'queue_not_found');
  }

  const updatedQueue = await getPrisma().queue.update({
    where: { id: queueId },
    data: {
      status: 'PAUSED',
      pausedAt: new Date()
    },
    include: {
      project: true,
      retryPolicy: true,
      _count: {
        select: {
          jobs: true,
          scheduledJobs: true,
          deadLetterEntries: true
        }
      }
    }
  });

  return withPriorityAlias(updatedQueue);
}

export async function resumeQueue(userId: string, projectId: string, queueId: string) {
  const existingQueue = await getPrisma().queue.findFirst({
    where: {
      id: queueId,
      projectId,
      project: {
        createdByUserId: userId
      }
    }
  });

  if (!existingQueue) {
    throw new ApiError(404, 'Queue not found', 'queue_not_found');
  }

  const updatedQueue = await getPrisma().queue.update({
    where: { id: queueId },
    data: {
      status: 'ACTIVE',
      pausedAt: null
    },
    include: {
      project: true,
      retryPolicy: true,
      _count: {
        select: {
          jobs: true,
          scheduledJobs: true,
          deadLetterEntries: true
        }
      }
    }
  });

  return withPriorityAlias(updatedQueue);
}

export async function getQueueStats(userId: string, projectId: string, queueId: string): Promise<QueueStats> {
  const prismaClient = getPrisma();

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

  const [totalJobs, queuedJobs, runningJobs, completedJobs, failedJobs, deadLetterJobs] = await prismaClient.$transaction([
    prismaClient.job.count({ where: { queueId } }),
    prismaClient.job.count({ where: { queueId, status: 'QUEUED' } }),
    prismaClient.job.count({ where: { queueId, status: 'RUNNING' } }),
    prismaClient.job.count({ where: { queueId, status: 'COMPLETED' } }),
    prismaClient.job.count({ where: { queueId, status: 'FAILED' } }),
    prismaClient.job.count({ where: { queueId, status: 'DEAD_LETTERED' } })
  ]);

  return {
    totalJobs,
    queuedJobs,
    runningJobs,
    completedJobs,
    failedJobs,
    deadLetterJobs
  };
}

export const queueService = {
  createQueue,
  getQueues,
  getQueueById,
  updateQueue,
  deleteQueue,
  pauseQueue,
  resumeQueue,
  getQueueStats
};
