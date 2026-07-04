import { ApiError } from '../../common/errors/api-error.js';

type Body = Record<string, unknown>;

function isBody(value: unknown): value is Body {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, message, 'validation_error');
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new ApiError(400, message, 'validation_error');
  }

  return trimmed;
}

function optionalString(value: unknown, maxLength: number, message: string): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new ApiError(400, message, 'validation_error');
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ApiError(400, message, 'validation_error');
  }

  return trimmed.length > 0 ? trimmed : null;
}

function parseInteger(value: unknown, fallback: number, fieldName: string, min: number, max?: number): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);

  if (!Number.isInteger(parsed) || parsed < min || (typeof max === 'number' && parsed > max)) {
    const rangeText = typeof max === 'number' ? `between ${min} and ${max}` : `greater than or equal to ${min}`;
    throw new ApiError(400, `${fieldName} must be ${rangeText}`, 'validation_error');
  }

  return parsed;
}

function parseBoolean(value: unknown, fallback: boolean, fieldName: string): boolean {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') {
      return true;
    }

    if (value.toLowerCase() === 'false') {
      return false;
    }
  }

  throw new ApiError(400, `${fieldName} must be a boolean`, 'validation_error');
}

function rejectInvalidBody(): never {
  throw new ApiError(400, 'Request body must be a JSON object', 'validation_error');
}

function rejectInvalidQuery(): never {
  throw new ApiError(400, 'Query parameters are invalid', 'validation_error');
}

export interface QueueRetryPolicyInput {
  strategy?: 'FIXED' | 'LINEAR' | 'EXPONENTIAL';
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  jitterPercent?: number;
}

export interface CreateQueueInput {
  name: string;
  priority?: number;
  concurrencyLimit?: number;
  priorityDefault?: number;
  status?: 'ACTIVE' | 'PAUSED';
  retryPolicy?: QueueRetryPolicyInput;
}

export interface UpdateQueueInput {
  name?: string;
  priority?: number;
  concurrencyLimit?: number;
  priorityDefault?: number;
  status?: 'ACTIVE' | 'PAUSED';
  retryPolicy?: QueueRetryPolicyInput | null;
}

export interface QueueListQuery {
  page: number;
  limit: number;
  search?: string;
}

export function validateProjectParams(params: unknown): { projectId: string } {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const projectId = requireString(params.projectId, 'projectId is required');

  if (!isUuid(projectId)) {
    throw new ApiError(400, 'projectId must be a valid UUID', 'validation_error');
  }

  return { projectId };
}

export function validateQueueParams(params: unknown): { queueId: string } {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const queueId = requireString(params.queueId, 'queueId is required');

  if (!isUuid(queueId)) {
    throw new ApiError(400, 'queueId must be a valid UUID', 'validation_error');
  }

  return { queueId };
}

export function validateCreateQueueBody(body: unknown): CreateQueueInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    name: requireString(body.name, 'name is required'),
    priority: parseInteger(body.priority, 0, 'priority', -1000000, 1000000),
    concurrencyLimit: parseInteger(body.concurrencyLimit, 1, 'concurrencyLimit', 1, 1000000),
    priorityDefault: parseInteger(body.priorityDefault, 0, 'priorityDefault', -1000000, 1000000),
    status: (() => {
      if (body.status === undefined) {
        return 'ACTIVE';
      }

      const status = requireString(body.status, 'status is required');
      if (status !== 'ACTIVE' && status !== 'PAUSED') {
        throw new ApiError(400, 'status must be ACTIVE or PAUSED', 'validation_error');
      }
      return status;
    })(),
    retryPolicy: body.retryPolicy === undefined ? undefined : validateRetryPolicy(body.retryPolicy)
  };
}

export function validateUpdateQueueBody(body: unknown): UpdateQueueInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, 'name');
  const hasPriority = Object.prototype.hasOwnProperty.call(body, 'priority');
  const hasConcurrencyLimit = Object.prototype.hasOwnProperty.call(body, 'concurrencyLimit');
  const hasPriorityDefault = Object.prototype.hasOwnProperty.call(body, 'priorityDefault');
  const hasStatus = Object.prototype.hasOwnProperty.call(body, 'status');
  const hasRetryPolicy = Object.prototype.hasOwnProperty.call(body, 'retryPolicy');

  if (!hasName && !hasPriority && !hasConcurrencyLimit && !hasPriorityDefault && !hasStatus && !hasRetryPolicy) {
    throw new ApiError(400, 'At least one field must be provided', 'validation_error');
  }

  const result: UpdateQueueInput = {};

  if (hasName) {
    result.name = requireString(body.name, 'name is required');
  }

  if (hasPriority) {
    result.priority = parseInteger(body.priority, 0, 'priority', -1000000, 1000000);
  }

  if (hasConcurrencyLimit) {
    result.concurrencyLimit = parseInteger(body.concurrencyLimit, 1, 'concurrencyLimit', 1, 1000000);
  }

  if (hasPriorityDefault) {
    result.priorityDefault = parseInteger(body.priorityDefault, 0, 'priorityDefault', -1000000, 1000000);
  }

  if (hasStatus) {
    const status = requireString(body.status, 'status is required');
    if (status !== 'ACTIVE' && status !== 'PAUSED') {
      throw new ApiError(400, 'status must be ACTIVE or PAUSED', 'validation_error');
    }
    result.status = status;
  }

  if (hasRetryPolicy) {
    result.retryPolicy = body.retryPolicy === null ? null : validateRetryPolicy(body.retryPolicy);
  }

  return result;
}

export function validateQueueQuery(query: unknown): QueueListQuery {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) {
    rejectInvalidQuery();
  }

  const record = query as Record<string, unknown>;
  const page = parseInteger(record.page, 1, 'page', 1);
  const limit = parseInteger(record.limit, 10, 'limit', 1, 100);

  return {
    page,
    limit,
    search: optionalString(record.search, 100, 'search must be a string up to 100 characters') ?? undefined
  };
}

function validateRetryPolicy(value: unknown): QueueRetryPolicyInput {
  if (!isBody(value)) {
    throw new ApiError(400, 'retryPolicy must be a JSON object', 'validation_error');
  }

  const result: QueueRetryPolicyInput = {};

  if (value.strategy !== undefined) {
    const strategy = requireString(value.strategy, 'strategy is required');
    if (strategy !== 'FIXED' && strategy !== 'LINEAR' && strategy !== 'EXPONENTIAL') {
      throw new ApiError(400, 'strategy must be FIXED, LINEAR, or EXPONENTIAL', 'validation_error');
    }
    result.strategy = strategy;
  }

  if (value.maxAttempts !== undefined) {
    result.maxAttempts = parseInteger(value.maxAttempts, 3, 'maxAttempts', 1, 1000);
  }

  if (value.initialDelayMs !== undefined) {
    result.initialDelayMs = parseInteger(value.initialDelayMs, 1000, 'initialDelayMs', 0, 86400000);
  }

  if (value.maxDelayMs !== undefined) {
    result.maxDelayMs = parseInteger(value.maxDelayMs, 60000, 'maxDelayMs', 0, 86400000);
  }

  if (value.backoffMultiplier !== undefined) {
    const parsed = typeof value.backoffMultiplier === 'string' ? Number(value.backoffMultiplier) : Number(value.backoffMultiplier);
    if (!Number.isFinite(parsed) || parsed < 1) {
      throw new ApiError(400, 'backoffMultiplier must be a number greater than or equal to 1', 'validation_error');
    }
    result.backoffMultiplier = parsed;
  }

  if (value.jitterPercent !== undefined) {
    const parsed = typeof value.jitterPercent === 'string' ? Number(value.jitterPercent) : Number(value.jitterPercent);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      throw new ApiError(400, 'jitterPercent must be between 0 and 100', 'validation_error');
    }
    result.jitterPercent = parsed;
  }

  return result;
}
