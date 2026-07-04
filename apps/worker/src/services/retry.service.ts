import { JobStatus, Prisma, PrismaClient } from '@prisma/client';
import { buildRetryDecision, type RetryDecision, type RetryExecutionContext, type RetryPolicyLike } from './retry.strategy.js';

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'retry', event, ...details }));
}

function logError(event: string, details: Record<string, unknown>): void {
  console.error(JSON.stringify({ level: 'error', scope: 'retry', event, ...details }));
}

function extractErrorCode(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }

  return fallback;
}

export interface RetryFailureContext {
  job: RetryExecutionContext;
  executionId: string;
  startedAt: Date;
  error: unknown;
  workerId: string;
}

export interface RetryFailureResult {
  outcome: 'RETRYING' | 'DEAD_LETTERED';
  decision: RetryDecision;
  errorCode: string;
  errorMessage: string;
}

export class RetryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly defaultRetryDelayMs: number
  ) {}

  async handleFailedExecution(context: RetryFailureContext): Promise<RetryFailureResult> {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - context.startedAt.getTime();
    const errorMessage = context.error instanceof Error ? context.error.message : String(context.error);
    const errorCode = extractErrorCode(context.error, 'JOB_FAILED');
    const decision = buildRetryDecision(context.job.queue.retryPolicy, context.job.attempts, this.defaultRetryDelayMs, finishedAt);

    await this.prisma.$transaction(async (tx) => {
      await tx.jobExecution.update({
        where: {
          id: context.executionId
        },
        data: {
          status: JobStatus.FAILED,
          finishedAt,
          durationMs,
          errorCode,
          errorMessage,
          heartbeatAt: finishedAt
        }
      });

      await tx.job.update({
        where: {
          id: context.job.id
        },
        data: {
          status: JobStatus.FAILED,
          failedAt: finishedAt,
          claimExpiresAt: null,
          lastErrorCode: errorCode,
          lastErrorMessage: errorMessage
        }
      });

      if (decision.shouldRetry) {
        await tx.job.update({
          where: {
            id: context.job.id
          },
          data: {
            status: JobStatus.RETRYING,
            attempts: {
              increment: 1
            },
            workerId: null,
            claimedAt: null,
            claimExpiresAt: null,
            startedAt: null,
            failedAt: finishedAt,
            scheduledAt: decision.nextRunAt,
            lastErrorCode: errorCode,
            lastErrorMessage: errorMessage
          }
        });

        await tx.jobLog.create({
          data: {
            jobId: context.job.id,
            executionId: context.executionId,
            level: 'error',
            message: 'Job execution failed and will be retried',
            metadata: {
              strategy: decision.strategy,
              attemptNumber: decision.attemptNumber,
              maxAttempts: decision.maxAttempts,
              delayMs: decision.delayMs,
              nextRunAt: decision.nextRunAt.toISOString(),
              errorCode,
              errorMessage
            }
          }
        });
      } else {
        await tx.job.update({
          where: {
            id: context.job.id
          },
          data: {
            status: JobStatus.DEAD_LETTERED,
            attempts: {
              increment: 1
            },
            workerId: null,
            claimedAt: null,
            claimExpiresAt: null,
            startedAt: null,
            failedAt: finishedAt,
            deadLetteredAt: finishedAt,
            lastErrorCode: errorCode,
            lastErrorMessage: errorMessage
          }
        });

        await tx.deadLetterQueue.upsert({
          where: {
            jobId: context.job.id
          },
          create: {
            jobId: context.job.id,
            queueId: context.job.queueId,
            workerId: context.workerId,
            reason: errorMessage,
            payloadSnapshot: context.job.payload as Prisma.InputJsonValue,
            attempts: decision.attemptNumber,
            failedAt: finishedAt,
            metadata: {
              strategy: decision.strategy,
              maxAttempts: decision.maxAttempts,
              delayMs: decision.delayMs,
              errorCode
            }
          },
          update: {
            queueId: context.job.queueId,
            workerId: context.workerId,
            reason: errorMessage,
            payloadSnapshot: context.job.payload as Prisma.InputJsonValue,
            attempts: decision.attemptNumber,
            failedAt: finishedAt,
            metadata: {
              strategy: decision.strategy,
              maxAttempts: decision.maxAttempts,
              delayMs: decision.delayMs,
              errorCode
            }
          }
        });

        await tx.jobLog.create({
          data: {
            jobId: context.job.id,
            executionId: context.executionId,
            level: 'error',
            message: 'Job execution failed and was dead-lettered',
            metadata: {
              strategy: decision.strategy,
              attemptNumber: decision.attemptNumber,
              maxAttempts: decision.maxAttempts,
              errorCode,
              errorMessage
            }
          }
        });
      }
    });

    if (decision.shouldRetry) {
      logEvent('job.retry_scheduled', {
        jobId: context.job.id,
        executionId: context.executionId,
        queueId: context.job.queueId,
        strategy: decision.strategy,
        attemptNumber: decision.attemptNumber,
        maxAttempts: decision.maxAttempts,
        delayMs: decision.delayMs,
        nextRunAt: decision.nextRunAt.toISOString()
      });
    } else {
      logError('job.dead_lettered', {
        jobId: context.job.id,
        executionId: context.executionId,
        queueId: context.job.queueId,
        strategy: decision.strategy,
        attemptNumber: decision.attemptNumber,
        maxAttempts: decision.maxAttempts,
        errorCode,
        errorMessage
      });
    }

    return {
      outcome: decision.shouldRetry ? 'RETRYING' : 'DEAD_LETTERED',
      decision,
      errorCode,
      errorMessage
    };
  }
}

export function createRetryService(prisma: PrismaClient, defaultRetryDelayMs: number): RetryService {
  return new RetryService(prisma, defaultRetryDelayMs);
}
