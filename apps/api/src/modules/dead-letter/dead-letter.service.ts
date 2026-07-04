import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';
import type { DeadLetterListQuery } from './dead-letter.validation.js';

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
  console.info(JSON.stringify({ level: 'info', scope: 'dead-letter', event, ...details }));
}

type DeadLetterPayload = Prisma.DeadLetterQueueGetPayload<{
  include: {
    worker: true;
    queue: {
      include: {
        project: true;
      };
    };
    job: {
      include: {
        worker: true;
        queue: {
          include: {
            project: true;
          };
        };
        executions: {
          orderBy: {
            attemptNumber: 'asc';
          };
        };
        logs: {
          orderBy: {
            createdAt: 'asc';
          };
        };
      };
    };
  };
}>;

type DeadLetterListItem = ReturnType<typeof mapDeadLetter>;

export interface DeadLetterListResult {
  data: DeadLetterListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function mapWorker(worker: DeadLetterPayload['worker']): Record<string, unknown> | null {
  if (!worker) {
    return null;
  }

  return {
    id: worker.id,
    workerKey: worker.workerKey,
    hostname: worker.hostname,
    processId: worker.processId,
    version: worker.version,
    status: worker.status,
    maxConcurrency: worker.maxConcurrency,
    activeJobs: worker.activeJobs,
    lastSeenAt: worker.lastSeenAt,
    drainingAt: worker.drainingAt,
    createdAt: worker.createdAt,
    updatedAt: worker.updatedAt
  };
}

function mapDeadLetter(entry: DeadLetterPayload) {
  return {
    id: entry.id,
    jobId: entry.jobId,
    queueId: entry.queueId,
    reason: entry.reason,
    payloadSnapshot: entry.payloadSnapshot,
    attempts: entry.attempts,
    failedAt: entry.failedAt,
    metadata: entry.metadata ?? null,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    worker: mapWorker(entry.worker),
    job: {
      id: entry.job.id,
      status: entry.job.status,
      type: entry.job.type,
      priority: entry.job.priority,
      attempts: entry.job.attempts,
      scheduledAt: entry.job.scheduledAt,
      claimedAt: entry.job.claimedAt,
      startedAt: entry.job.startedAt,
      failedAt: entry.job.failedAt,
      deadLetteredAt: entry.job.deadLetteredAt,
      lastErrorCode: entry.job.lastErrorCode,
      lastErrorMessage: entry.job.lastErrorMessage,
      queue: {
        id: entry.job.queue.id,
        name: entry.job.queue.name,
        project: {
          id: entry.job.queue.project.id,
          name: entry.job.queue.project.name,
          slug: entry.job.queue.project.slug
        }
      },
      worker: mapWorker(entry.job.worker),
      executions: entry.job.executions,
      logs: entry.job.logs
    }
  };
}

function buildWhere(userId: string, search?: string): Prisma.DeadLetterQueueWhereInput {
  return {
    job: {
      queue: {
        project: {
          createdByUserId: userId
        }
      }
    },
    ...(search
      ? {
          OR: [
            {
              reason: {
                contains: search,
                mode: 'insensitive'
              }
            },
            {
              jobId: search
            },
            {
              queue: {
                name: {
                  contains: search,
                  mode: 'insensitive'
                }
              }
            },
            {
              job: {
                queue: {
                  name: {
                    contains: search,
                    mode: 'insensitive'
                  }
                }
              }
            }
          ]
        }
      : {})
  };
}

async function assertDeadLetterAccess(userId: string, deadLetterId: string): Promise<DeadLetterPayload> {
  const deadLetter = await getPrisma().deadLetterQueue.findFirst({
    where: {
      id: deadLetterId,
      job: {
        queue: {
          project: {
            createdByUserId: userId
          }
        }
      }
    },
    include: {
      worker: true,
      queue: {
        include: {
          project: true
        }
      },
      job: {
        include: {
          worker: true,
          queue: {
            include: {
              project: true
            }
          },
          executions: {
            orderBy: {
              attemptNumber: 'asc'
            }
          },
          logs: {
            orderBy: {
              createdAt: 'asc'
            }
          }
        }
      }
    }
  });

  if (!deadLetter) {
    throw new ApiError(404, 'Dead letter entry not found', 'dead_letter_not_found');
  }

  return deadLetter;
}

export async function getDeadLetters(userId: string, query: DeadLetterListQuery): Promise<DeadLetterListResult> {
  const prismaClient = getPrisma();
  const skip = (query.page - 1) * query.limit;
  const where = buildWhere(userId, query.search);

  const [total, data] = await prismaClient.$transaction([
    prismaClient.deadLetterQueue.count({ where }),
    prismaClient.deadLetterQueue.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: {
        failedAt: 'desc'
      },
      include: {
        worker: true,
        queue: {
          include: {
            project: true
          }
        },
        job: {
          include: {
            worker: true,
            queue: {
              include: {
                project: true
              }
            },
            executions: {
              orderBy: {
                attemptNumber: 'asc'
              }
            },
            logs: {
              orderBy: {
                createdAt: 'asc'
              }
            }
          }
        }
      }
    })
  ]);

  return {
    data: data.map(mapDeadLetter),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit))
    }
  };
}

export async function getDeadLetterById(userId: string, deadLetterId: string) {
  const deadLetter = await assertDeadLetterAccess(userId, deadLetterId);
  return mapDeadLetter(deadLetter);
}

export async function retryDeadLetter(userId: string, deadLetterId: string) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const deadLetter = await tx.deadLetterQueue.findFirst({
      where: {
        id: deadLetterId,
        job: {
          queue: {
            project: {
              createdByUserId: userId
            }
          }
        }
      },
      include: {
        job: true,
        worker: true
      }
    });

    if (!deadLetter) {
      throw new ApiError(404, 'Dead letter entry not found', 'dead_letter_not_found');
    }

    if (deadLetter.job.status !== 'DEAD_LETTERED') {
      throw new ApiError(409, 'Only dead-lettered jobs can be retried', 'invalid_job_state');
    }

    const retryTime = new Date();

    await tx.job.update({
      where: {
        id: deadLetter.jobId
      },
      data: {
        status: 'QUEUED',
        workerId: null,
        claimedAt: null,
        claimExpiresAt: null,
        startedAt: null,
        completedAt: null,
        failedAt: null,
        deadLetteredAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        scheduledAt: retryTime
      },
    });

    await tx.jobLog.create({
      data: {
        jobId: deadLetter.jobId,
        executionId: null,
        level: 'info',
        message: 'Dead letter job manually retried',
        metadata: {
          deadLetterId: deadLetter.id,
          previousAttempts: deadLetter.attempts,
          retryTime: retryTime.toISOString(),
          workerId: deadLetter.workerId
        }
      }
    });

    await tx.deadLetterQueue.delete({
      where: {
        id: deadLetter.id
      }
    });

    const updatedJob = await tx.job.findUnique({
      where: {
        id: deadLetter.jobId
      },
      include: {
        queue: true,
        worker: true,
        scheduledJob: true,
        executions: {
          orderBy: {
            attemptNumber: 'asc'
          }
        },
        deadLetterEntry: true
      }
    });

    if (!updatedJob) {
      throw new ApiError(404, 'Job not found after retry', 'job_not_found');
    }

    logEvent('dead_letter.retried', {
      deadLetterId,
      jobId: deadLetter.jobId,
      queueId: deadLetter.queueId,
      userId
    });

    return {
      job: updatedJob,
      retried: true
    };
  });
}

export async function deleteDeadLetter(userId: string, deadLetterId: string) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const deadLetter = await tx.deadLetterQueue.findFirst({
      where: {
        id: deadLetterId,
        job: {
          queue: {
            project: {
              createdByUserId: userId
            }
          }
        }
      }
    });

    if (!deadLetter) {
      throw new ApiError(404, 'Dead letter entry not found', 'dead_letter_not_found');
    }

    await tx.jobLog.create({
      data: {
        jobId: deadLetter.jobId,
        executionId: null,
        level: 'info',
        message: 'Dead letter entry deleted',
        metadata: {
          deadLetterId: deadLetter.id,
          attempts: deadLetter.attempts,
          workerId: deadLetter.workerId,
          failedAt: deadLetter.failedAt.toISOString()
        }
      }
    });

    await tx.deadLetterQueue.delete({
      where: {
        id: deadLetter.id
      }
    });

    logEvent('dead_letter.deleted', {
      deadLetterId,
      jobId: deadLetter.jobId,
      queueId: deadLetter.queueId,
      userId
    });

    return { deleted: true };
  });
}

export const deadLetterService = {
  getDeadLetters,
  getDeadLetterById,
  retryDeadLetter,
  deleteDeadLetter
};
