import { JobStatus, JobType, Prisma, PrismaClient, QueueStatus, WorkerStatus } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRetryService, type RetryService } from './retry.service.js';

dotenv.config({
  path: fileURLToPath(new URL('../../../../.env', import.meta.url)),
  override: true
});

class WorkerError extends Error {
  public readonly statusCode: number;

  public readonly code: string;

  constructor(statusCode: number, message: string, code = 'error') {
    super(message);
    this.name = 'WorkerError';
    this.statusCode = statusCode;
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface WorkerRuntimeOptions {
  workerKey: string;
  hostname: string;
  version: string;
  maxConcurrency: number;
  heartbeatTimeoutMs: number;
  claimLeaseMs: number;
  retryDelayMs: number;
}

type WorkerRecord = {
  id: string;
  workerKey: string;
  status: WorkerStatus;
};

type QueueWithPolicy = Prisma.QueueGetPayload<{
  include: {
    retryPolicy: true;
  };
}>;

type ClaimedJobRecord = Prisma.JobGetPayload<{
  include: {
    queue: {
      include: {
        retryPolicy: true;
      };
    };
    worker: true;
    scheduledJob: true;
    executions: true;
    deadLetterEntry: true;
  };
}>;

function buildDatabaseClient(): PrismaClient {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new WorkerError(500, 'DATABASE_URL is not configured', 'config_error');
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl })
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'worker', event, ...details }));
}

function logError(event: string, details: Record<string, unknown>): void {
  console.error(JSON.stringify({ level: 'error', scope: 'worker', event, ...details }));
}

export class WorkerService {
  private readonly prisma: PrismaClient;

  private readonly workerKey: string;

  private readonly hostname: string;

  private readonly version: string;

  private readonly maxConcurrency: number;

  private readonly heartbeatTimeoutMs: number;

  private readonly claimLeaseMs: number;

  private readonly retryService: RetryService;

  private workerRecord: WorkerRecord | null = null;

  private acceptingJobs = true;

  private draining = false;

  private shuttingDown = false;

  private claimInFlight = false;

  private readonly claimedJobIds = new Set<string>();

  private readonly activeExecutions = new Map<string, Promise<void>>();

  constructor(options: WorkerRuntimeOptions) {
    this.prisma = buildDatabaseClient();
    this.retryService = createRetryService(this.prisma, options.retryDelayMs);
    this.workerKey = options.workerKey;
    this.hostname = options.hostname;
    this.version = options.version;
    this.maxConcurrency = options.maxConcurrency;
    this.heartbeatTimeoutMs = options.heartbeatTimeoutMs;
    this.claimLeaseMs = options.claimLeaseMs;
  }

  async initialize(): Promise<void> {
    const now = new Date();

    const worker = await this.prisma.worker.upsert({
      where: {
        workerKey: this.workerKey
      },
      update: {
        hostname: this.hostname,
        processId: process.pid,
        version: this.version,
        status: WorkerStatus.ONLINE,
        maxConcurrency: this.maxConcurrency,
        activeJobs: 0,
        lastSeenAt: now,
        drainingAt: null
      },
      create: {
        workerKey: this.workerKey,
        hostname: this.hostname,
        processId: process.pid,
        version: this.version,
        status: WorkerStatus.ONLINE,
        maxConcurrency: this.maxConcurrency,
        activeJobs: 0,
        lastSeenAt: now,
        drainingAt: null
      }
    });

    this.workerRecord = {
      id: worker.id,
      workerKey: worker.workerKey,
      status: worker.status
    };

    await this.writeHeartbeat(now);

    logEvent('worker.initialized', {
      workerId: worker.id,
      workerKey: worker.workerKey,
      hostname: this.hostname,
      version: this.version,
      maxConcurrency: this.maxConcurrency
    });
  }

  isAcceptingJobs(): boolean {
    return this.acceptingJobs && !this.draining;
  }

  stopAcceptingJobs(): void {
    this.acceptingJobs = false;
  }

  getRunningJobCount(): number {
    return this.activeExecutions.size;
  }

  getActiveJobCount(): number {
    return this.claimedJobIds.size;
  }

  getMaxConcurrency(): number {
    return this.maxConcurrency;
  }

  getWorkerId(): string {
    if (!this.workerRecord) {
      throw new WorkerError(500, 'Worker has not been initialized', 'worker_not_initialized');
    }

    return this.workerRecord.id;
  }

  async beginDrain(): Promise<void> {
    this.acceptingJobs = false;
    this.draining = true;

    if (!this.workerRecord) {
      return;
    }

    const now = new Date();

    await this.prisma.worker.update({
      where: {
        id: this.workerRecord.id
      },
      data: {
        status: WorkerStatus.DRAINING,
        drainingAt: now,
        lastSeenAt: now
      }
    });

    logEvent('worker.draining', {
      workerId: this.workerRecord.id,
      activeJobs: this.getActiveJobCount(),
      runningJobs: this.getRunningJobCount()
    });
  }

  async waitForDrain(): Promise<void> {
    while (this.activeExecutions.size > 0) {
      await sleep(200);
    }
  }

  async completeShutdown(): Promise<void> {
    if (this.shuttingDown) {
      return;
    }

    this.shuttingDown = true;

    if (!this.workerRecord) {
      await this.prisma.$disconnect();
      return;
    }

    const now = new Date();

    await this.prisma.worker.update({
      where: {
        id: this.workerRecord.id
      },
      data: {
        status: WorkerStatus.OFFLINE,
        activeJobs: 0,
        drainingAt: null,
        lastSeenAt: now
      }
    });

    await this.prisma.$disconnect();

    logEvent('worker.offline', {
      workerId: this.workerRecord.id
    });
  }

  async sendHeartbeat(): Promise<void> {
    if (!this.workerRecord) {
      return;
    }

    await this.writeHeartbeat(new Date());
  }

  async detectAndRecoverStaleWorkers(): Promise<void> {
    if (!this.workerRecord) {
      return;
    }

    const cutoff = new Date(Date.now() - this.heartbeatTimeoutMs);
    const staleWorkers = await this.prisma.worker.findMany({
      where: {
        id: {
          not: this.workerRecord.id
        },
        lastSeenAt: {
          lt: cutoff
        },
        status: {
          in: [WorkerStatus.ONLINE, WorkerStatus.DRAINING, WorkerStatus.UNHEALTHY]
        }
      },
      select: {
        id: true,
        workerKey: true
      }
    });

    for (const staleWorker of staleWorkers) {
      const now = new Date();

      await this.prisma.$transaction(async (tx) => {
        const staleExecutions = await tx.jobExecution.findMany({
          where: {
            workerId: staleWorker.id,
            status: JobStatus.RUNNING
          },
          select: {
            id: true,
            startedAt: true
          }
        });

        await tx.worker.update({
          where: {
            id: staleWorker.id
          },
          data: {
            status: WorkerStatus.UNHEALTHY,
            activeJobs: 0,
            drainingAt: null
          }
        });

        for (const execution of staleExecutions) {
          await tx.jobExecution.update({
            where: {
              id: execution.id
            },
            data: {
              status: JobStatus.FAILED,
              finishedAt: now,
              durationMs: Math.max(0, now.getTime() - execution.startedAt.getTime()),
              errorCode: 'WORKER_HEARTBEAT_TIMEOUT',
              errorMessage: 'Worker heartbeat timed out',
              heartbeatAt: now
            }
          });
        }

        await tx.job.updateMany({
          where: {
            workerId: staleWorker.id,
            status: {
              in: [JobStatus.CLAIMED, JobStatus.RUNNING]
            }
          },
          data: {
            status: JobStatus.RETRYING,
            workerId: null,
            claimedAt: null,
            claimExpiresAt: null,
            startedAt: null,
            scheduledAt: now,
            lastErrorCode: 'WORKER_HEARTBEAT_TIMEOUT',
            lastErrorMessage: 'Worker heartbeat timed out'
          }
        });
      });

      logError('worker.recovered_stale_worker', {
        staleWorkerId: staleWorker.id,
        staleWorkerKey: staleWorker.workerKey
      });
    }
  }

  async pollAndDispatch(): Promise<void> {
    if (!this.isAcceptingJobs() || this.claimInFlight || !this.workerRecord) {
      return;
    }

    this.claimInFlight = true;

    try {
      await this.detectAndRecoverStaleWorkers();

      let workerSlots = this.maxConcurrency - this.claimedJobIds.size;
      if (workerSlots <= 0) {
        return;
      }

      const activeQueues = await this.prisma.queue.findMany({
        where: {
          status: QueueStatus.ACTIVE
        },
        include: {
          retryPolicy: true
        },
        orderBy: [
          { priorityDefault: 'desc' },
          { createdAt: 'asc' }
        ]
      });

      for (const queue of activeQueues) {
        if (!this.isAcceptingJobs()) {
          break;
        }

        workerSlots = this.maxConcurrency - this.claimedJobIds.size;
        if (workerSlots <= 0) {
          break;
        }

        const activeQueueJobs = await this.prisma.job.count({
          where: {
            queueId: queue.id,
            status: {
              in: [JobStatus.CLAIMED, JobStatus.RUNNING]
            }
          }
        });

        let queueSlots = queue.concurrencyLimit - activeQueueJobs;

        while (queueSlots > 0 && workerSlots > 0 && this.isAcceptingJobs()) {
          const claimedJob = await this.claimNextJob(queue);
          if (!claimedJob) {
            break;
          }

          queueSlots -= 1;
          workerSlots -= 1;

          void this.launchExecution(claimedJob).catch((error) => {
            logError('job.launch_failed', {
              jobId: claimedJob.id,
              queueId: queue.id,
              error: error instanceof Error ? error.message : String(error)
            });
          });
        }
      }
    } finally {
      this.claimInFlight = false;
    }
  }

  async cancelInFlightJob(jobId: string): Promise<void> {
    if (this.activeExecutions.has(jobId)) {
      await this.activeExecutions.get(jobId);
    }
  }

  private async claimNextJob(queue: QueueWithPolicy): Promise<ClaimedJobRecord | null> {
    if (!this.workerRecord) {
      return null;
    }

    const workerId = this.workerRecord.id;
    const now = new Date();
    const claimExpiresAt = new Date(Date.now() + this.claimLeaseMs);

    const claimedJob = await this.prisma.$transaction(async (tx) => {
      const candidate = await tx.job.findFirst({
        where: {
          queueId: queue.id,
          status: {
            in: [JobStatus.QUEUED, JobStatus.SCHEDULED, JobStatus.RETRYING]
          },
          scheduledAt: {
            lte: now
          },
          OR: [
            {
              workerId: null
            },
            {
              claimExpiresAt: {
                lt: now
              }
            }
          ]
        },
        orderBy: [
          { priority: 'desc' },
          { scheduledAt: 'asc' },
          { createdAt: 'asc' }
        ],
        include: {
          queue: {
            include: {
              retryPolicy: true
            }
          },
          worker: true,
          scheduledJob: true,
          executions: true,
          deadLetterEntry: true
        }
      });

      if (!candidate) {
        return null;
      }

      const claimed = await tx.job.updateMany({
        where: {
          id: candidate.id,
          queueId: queue.id,
          status: candidate.status,
          scheduledAt: {
            lte: now
          },
          OR: [
            {
              workerId: null
            },
            {
              claimExpiresAt: {
                lt: now
              }
            }
          ]
        },
        data: {
          status: JobStatus.CLAIMED,
          workerId,
          claimedAt: now,
          claimExpiresAt
        }
      });

      if (claimed.count === 0) {
        return null;
      }

      const nextActiveJobs = this.getActiveJobCount() + 1;

      await tx.worker.update({
        where: {
          id: workerId
        },
        data: {
          activeJobs: nextActiveJobs,
          lastSeenAt: now,
          status: this.draining ? WorkerStatus.DRAINING : WorkerStatus.ONLINE,
          processId: process.pid,
          hostname: this.hostname,
          version: this.version,
          maxConcurrency: this.maxConcurrency
        }
      });

      return {
        ...candidate,
        status: JobStatus.CLAIMED,
        workerId,
        claimedAt: now,
        claimExpiresAt
      } as ClaimedJobRecord;
    });

    if (!claimedJob) {
      return null;
    }

    this.claimedJobIds.add(claimedJob.id);

    return claimedJob;
  }

  private launchExecution(job: ClaimedJobRecord): Promise<void> {
    if (this.activeExecutions.has(job.id)) {
      return Promise.resolve();
    }

    const executionPromise = this.executeClaimedJob(job);
    this.activeExecutions.set(job.id, executionPromise);

    return executionPromise.finally(() => {
      this.activeExecutions.delete(job.id);
    });
  }

  private async executeClaimedJob(job: ClaimedJobRecord): Promise<void> {
    if (!this.workerRecord) {
      return;
    }

    const workerId = this.workerRecord.id;
    const startedAt = new Date();
    const attemptNumber = job.attempts + 1;
    const executionId = randomUUID();
    let executionCreated = false;

    logEvent('job.execution_started', {
      jobId: job.id,
      queueId: job.queueId,
      workerId,
      attemptNumber,
      jobType: job.type
    });

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.job.update({
          where: {
            id: job.id
          },
          data: {
            status: JobStatus.RUNNING,
            workerId,
            startedAt,
            claimExpiresAt: new Date(Date.now() + this.claimLeaseMs)
          }
        });

        await tx.jobExecution.create({
          data: {
            id: executionId,
            jobId: job.id,
            workerId,
            attemptNumber,
            status: JobStatus.RUNNING,
            startedAt,
            heartbeatAt: startedAt,
            metadata: {
              queueId: job.queueId,
              queueName: job.queue.name,
              jobType: job.type,
              priority: job.priority,
              scheduledAt: job.scheduledAt.toISOString()
            }
          }
        });

        await tx.jobLog.create({
          data: {
            jobId: job.id,
            executionId,
            level: 'info',
            message: 'Job execution started',
            metadata: {
              attemptNumber,
              workerId
            }
          }
        });
      });

      executionCreated = true;

      const output = await this.performJob(job);
      await this.finalizeSuccessfulExecution(job.id, executionId, startedAt, output);
    } catch (error) {
      if (executionCreated) {
        await this.finalizeFailedExecution(job, executionId, startedAt, error);
      } else {
        logError('job.execution_start_failed', {
          jobId: job.id,
          queueId: job.queueId,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    } finally {
      this.claimedJobIds.delete(job.id);

      if (this.workerRecord) {
        const now = new Date();

        await this.prisma.worker.update({
          where: {
            id: workerId
          },
          data: {
            activeJobs: this.getActiveJobCount(),
            lastSeenAt: now,
            status: this.draining ? WorkerStatus.DRAINING : WorkerStatus.ONLINE
          }
        });
      }
    }
  }

  private async performJob(job: ClaimedJobRecord): Promise<Prisma.InputJsonValue> {
    return {
      acknowledged: true,
      jobId: job.id,
      queueId: job.queueId,
      workerId: this.workerRecord?.id ?? null,
      completedAt: new Date().toISOString()
    };
  }

  private async finalizeSuccessfulExecution(
    jobId: string,
    executionId: string,
    startedAt: Date,
    output: Prisma.InputJsonValue
  ): Promise<void> {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();

    await this.prisma.$transaction(async (tx) => {
      await tx.jobExecution.update({
        where: {
          id: executionId
        },
        data: {
          status: JobStatus.COMPLETED,
          finishedAt,
          durationMs,
          output,
          heartbeatAt: finishedAt,
          errorCode: null,
          errorMessage: null
        }
      });

      await tx.job.update({
        where: {
          id: jobId
        },
        data: {
          status: JobStatus.COMPLETED,
          completedAt: finishedAt,
          claimExpiresAt: null,
          lastErrorCode: null,
          lastErrorMessage: null
        }
      });

      await tx.jobLog.create({
        data: {
          jobId,
          executionId,
          level: 'info',
          message: 'Job execution completed',
          metadata: {
            finishedAt: finishedAt.toISOString(),
            durationMs
          }
        }
      });
    });

    logEvent('job.execution_completed', {
      jobId,
      executionId,
      durationMs
    });
  }

  private async finalizeFailedExecution(
    job: ClaimedJobRecord,
    executionId: string,
    startedAt: Date,
    error: unknown
  ): Promise<void> {
    const workerId = this.workerRecord?.id;

    if (!workerId) {
      return;
    }

    const result = await this.retryService.handleFailedExecution({
      job,
      executionId,
      startedAt,
      error,
      workerId
    });

    logError('job.execution_failed', {
      jobId: job.id,
      executionId,
      queueId: job.queueId,
      outcome: result.outcome,
      strategy: result.decision.strategy,
      attemptNumber: result.decision.attemptNumber,
      maxAttempts: result.decision.maxAttempts,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage
    });
  }

  private async writeHeartbeat(sentAt: Date): Promise<void> {
    if (!this.workerRecord) {
      return;
    }

    const activeJobs = this.getActiveJobCount();
    const runningJobs = this.getRunningJobCount();

    await this.prisma.$transaction(async (tx) => {
      await tx.worker.update({
        where: {
          id: this.workerRecord!.id
        },
        data: {
          status: this.draining ? WorkerStatus.DRAINING : WorkerStatus.ONLINE,
          activeJobs,
          lastSeenAt: sentAt,
          processId: process.pid,
          hostname: this.hostname,
          version: this.version,
          maxConcurrency: this.maxConcurrency
        }
      });

      await tx.workerHeartbeat.create({
        data: {
          workerId: this.workerRecord!.id,
          sentAt,
          activeJobs,
          metadata: {
            hostname: this.hostname,
            version: this.version,
            processId: process.pid,
            runningJobs,
            acceptingJobs: this.isAcceptingJobs(),
            draining: this.draining
          }
        }
      });

      await tx.job.updateMany({
        where: {
          workerId: this.workerRecord!.id,
          status: {
            in: [JobStatus.CLAIMED, JobStatus.RUNNING]
          }
        },
        data: {
          claimExpiresAt: new Date(Date.now() + this.claimLeaseMs)
        }
      });
    });
  }
}

export function createWorkerService(options: WorkerRuntimeOptions): WorkerService {
  return new WorkerService(options);
}

export function defaultWorkerRuntimeOptions(): WorkerRuntimeOptions {
  return {
    workerKey: process.env.WORKER_KEY ?? `${os.hostname()}-${process.pid}-${randomUUID()}`,
    hostname: process.env.WORKER_HOSTNAME ?? os.hostname(),
    version: process.env.WORKER_VERSION ?? '1.0.0',
    maxConcurrency: Number(process.env.WORKER_MAX_CONCURRENCY ?? 4),
    heartbeatTimeoutMs: Number(process.env.WORKER_HEARTBEAT_TIMEOUT_MS ?? 30000),
    claimLeaseMs: Number(process.env.WORKER_CLAIM_LEASE_MS ?? 60000),
    retryDelayMs: Number(process.env.WORKER_RETRY_DELAY_MS ?? 1000)
  };
}
