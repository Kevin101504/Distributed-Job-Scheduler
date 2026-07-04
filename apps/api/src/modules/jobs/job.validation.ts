import { JobStatus, JobType } from '@prisma/client';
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

function optionalString(value: unknown, maxLength: number, message: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new ApiError(400, message, 'validation_error');
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  if (trimmed.length > maxLength) {
    throw new ApiError(400, message, 'validation_error');
  }

  return trimmed;
}

function optionalNullableString(value: unknown, maxLength: number, message: string): string | null | undefined {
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

  if (!trimmed) {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw new ApiError(400, message, 'validation_error');
  }

  return trimmed;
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

function parseDate(value: unknown, fieldName: string): Date {
  const raw = requireString(value, `${fieldName} is required`);
  const date = new Date(raw);

  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, `${fieldName} must be a valid ISO date`, 'validation_error');
  }

  return date;
}

function parseDateRangeValue(value: unknown, fieldName: string): Date | undefined {
  if (value === undefined) {
    return undefined;
  }

  const date = new Date(requireString(value, `${fieldName} must be a valid ISO date`));

  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, `${fieldName} must be a valid ISO date`, 'validation_error');
  }

  return date;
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

export interface JobFiltersQuery {
  page: number;
  limit: number;
  status?: JobStatus;
  workerId?: string;
  type?: JobType;
  from?: Date;
  to?: Date;
}

export interface JobParams {
  jobId: string;
}

export interface ProjectQueueParams {
  projectId: string;
  queueId: string;
}

export interface CreateImmediateJobInput {
  payload: unknown;
  priority?: number;
  idempotencyKey?: string;
}

export interface CreateDelayedJobInput {
  payload: unknown;
  delayMs: number;
  priority?: number;
  idempotencyKey?: string;
}

export interface CreateScheduledJobInput {
  name?: string;
  payload: unknown;
  scheduledAt: Date;
  priority?: number;
  idempotencyKey?: string;
}

export interface CreateRecurringJobInput {
  name?: string;
  payload: unknown;
  cronExpression: string;
  timezone?: string;
  nextRunAt?: Date;
  priority?: number;
  idempotencyKey?: string;
}

export interface BatchJobItemInput {
  payload: unknown;
  priority?: number;
  idempotencyKey?: string;
}

export interface CreateBatchJobsInput {
  jobs: BatchJobItemInput[];
}

export function validateProjectQueueParams(params: unknown): ProjectQueueParams {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const projectId = requireString(params.projectId, 'projectId is required');
  const queueId = requireString(params.queueId, 'queueId is required');

  if (!isUuid(projectId)) {
    throw new ApiError(400, 'projectId must be a valid UUID', 'validation_error');
  }

  if (!isUuid(queueId)) {
    throw new ApiError(400, 'queueId must be a valid UUID', 'validation_error');
  }

  return { projectId, queueId };
}

export function validateJobParams(params: unknown): JobParams {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const jobId = requireString(params.jobId, 'jobId is required');

  if (!isUuid(jobId)) {
    throw new ApiError(400, 'jobId must be a valid UUID', 'validation_error');
  }

  return { jobId };
}

export function validateJobFiltersQuery(query: unknown): JobFiltersQuery {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) {
    rejectInvalidQuery();
  }

  const record = query as Record<string, unknown>;
  const page = parseInteger(record.page, 1, 'page', 1);
  const limit = parseInteger(record.limit, 10, 'limit', 1, 100);

  const status = optionalString(record.status, 50, 'status must be a string');
  if (status && !Object.values(JobStatus).includes(status as JobStatus)) {
    throw new ApiError(400, 'status must be a valid job status', 'validation_error');
  }

  const type = optionalString(record.type, 50, 'type must be a string');
  if (type && !Object.values(JobType).includes(type as JobType)) {
    throw new ApiError(400, 'type must be a valid job type', 'validation_error');
  }

  const workerId = optionalString(record.workerId, 50, 'workerId must be a string');
  if (workerId && !isUuid(workerId)) {
    throw new ApiError(400, 'workerId must be a valid UUID', 'validation_error');
  }

  return {
    page,
    limit,
    status: status as JobStatus | undefined,
    workerId,
    type: type as JobType | undefined,
    from: parseDateRangeValue(record.from, 'from'),
    to: parseDateRangeValue(record.to, 'to')
  };
}

export function validateImmediateJobBody(body: unknown): CreateImmediateJobInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    payload: body.payload,
    priority: parseInteger(body.priority, 0, 'priority', -1000000, 1000000),
    idempotencyKey: optionalString(body.idempotencyKey, 200, 'idempotencyKey must be a string up to 200 characters')
  };
}

export function validateDelayedJobBody(body: unknown): CreateDelayedJobInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    payload: body.payload,
    delayMs: parseInteger(body.delayMs, 0, 'delayMs', 1, 31536000000),
    priority: parseInteger(body.priority, 0, 'priority', -1000000, 1000000),
    idempotencyKey: optionalString(body.idempotencyKey, 200, 'idempotencyKey must be a string up to 200 characters')
  };
}

export function validateScheduledJobBody(body: unknown): CreateScheduledJobInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    name: optionalString(body.name, 200, 'name must be a string up to 200 characters'),
    payload: body.payload,
    scheduledAt: parseDate(body.scheduledAt, 'scheduledAt'),
    priority: parseInteger(body.priority, 0, 'priority', -1000000, 1000000),
    idempotencyKey: optionalString(body.idempotencyKey, 200, 'idempotencyKey must be a string up to 200 characters')
  };
}

export function validateRecurringJobBody(body: unknown): CreateRecurringJobInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    name: optionalString(body.name, 200, 'name must be a string up to 200 characters'),
    payload: body.payload,
    cronExpression: requireString(body.cronExpression, 'cronExpression is required'),
    timezone: optionalString(body.timezone, 100, 'timezone must be a string up to 100 characters'),
    nextRunAt: body.nextRunAt === undefined ? undefined : parseDate(body.nextRunAt, 'nextRunAt'),
    priority: parseInteger(body.priority, 0, 'priority', -1000000, 1000000),
    idempotencyKey: optionalString(body.idempotencyKey, 200, 'idempotencyKey must be a string up to 200 characters')
  };
}

export function validateBatchJobsBody(body: unknown): CreateBatchJobsInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  if (!Array.isArray(body.jobs) || body.jobs.length === 0) {
    throw new ApiError(400, 'jobs must be a non-empty array', 'validation_error');
  }

  if (body.jobs.length > 100) {
    throw new ApiError(400, 'jobs must contain 100 items or fewer', 'validation_error');
  }

  return {
    jobs: body.jobs.map((item, index) => {
      if (!isBody(item)) {
        throw new ApiError(400, `jobs[${index}] must be a JSON object`, 'validation_error');
      }

      return {
        payload: item.payload,
        priority: parseInteger(item.priority, 0, `jobs[${index}].priority`, -1000000, 1000000),
        idempotencyKey: optionalString(item.idempotencyKey, 200, `jobs[${index}].idempotencyKey must be a string up to 200 characters`)
      };
    })
  };
}

export function validateRetryToggleBody(body: unknown): { force?: boolean } {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  const hasForce = Object.prototype.hasOwnProperty.call(body, 'force');

  return {
    force: hasForce ? parseBoolean(body.force, false, 'force') : undefined
  };
}
