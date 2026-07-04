import type { RetryStrategy, Prisma } from '@prisma/client';

export type RetryStrategyName = Extract<RetryStrategy, 'FIXED' | 'LINEAR' | 'EXPONENTIAL'>;

export interface RetryPolicyLike {
  strategy?: RetryStrategyName;
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  jitterPercent?: number;
}

export interface RetryDecision {
  shouldRetry: boolean;
  attemptNumber: number;
  maxAttempts: number;
  delayMs: number;
  nextRunAt: Date;
  strategy: RetryStrategyName;
}

export interface RetryExecutionContext {
  id: string;
  queueId: string;
  type: string;
  attempts: number;
  payload: Prisma.JsonValue;
  queue: {
    retryPolicy: RetryPolicyLike | null;
  };
}

export function getRetryStrategy(policy: RetryPolicyLike | null | undefined): RetryStrategyName {
  return policy?.strategy ?? 'EXPONENTIAL';
}

export function calculateRetryDelayMs(
  policy: RetryPolicyLike | null | undefined,
  attemptNumber: number,
  defaultDelayMs: number
): number {
  const strategy = getRetryStrategy(policy);
  const safeAttemptNumber = Math.max(1, attemptNumber);
  const initialDelayMs = policy?.initialDelayMs ?? defaultDelayMs;
  const maxDelayMs = policy?.maxDelayMs ?? 60000;
  const backoffMultiplier = policy?.backoffMultiplier ?? 2;
  const jitterPercent = policy?.jitterPercent ?? 0;

  let baseDelayMs = initialDelayMs;

  if (strategy === 'LINEAR') {
    baseDelayMs = initialDelayMs * safeAttemptNumber;
  } else if (strategy === 'EXPONENTIAL') {
    baseDelayMs = Math.round(initialDelayMs * Math.pow(backoffMultiplier, safeAttemptNumber - 1));
  }

  const clampedDelayMs = Math.min(maxDelayMs, Math.max(0, baseDelayMs));
  const jitterMs = jitterPercent > 0 ? Math.round(clampedDelayMs * (jitterPercent / 100) * Math.random()) : 0;

  return clampedDelayMs + jitterMs;
}

export function buildRetryDecision(
  policy: RetryPolicyLike | null | undefined,
  currentAttempts: number,
  defaultDelayMs: number,
  now = new Date()
): RetryDecision {
  const attemptNumber = currentAttempts + 1;
  const strategy = getRetryStrategy(policy);
  const maxAttempts = Math.max(1, policy?.maxAttempts ?? 3);
  const shouldRetry = attemptNumber < maxAttempts;
  const delayMs = calculateRetryDelayMs(policy, attemptNumber, defaultDelayMs);

  return {
    shouldRetry,
    attemptNumber,
    maxAttempts,
    delayMs,
    nextRunAt: new Date(now.getTime() + delayMs),
    strategy
  };
}
