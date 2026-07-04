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

function parsePositiveInteger(value: unknown, fallback: number, fieldName: string): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, `${fieldName} must be a positive integer`, 'validation_error');
  }

  return parsed;
}

function rejectInvalidBody(): never {
  throw new ApiError(400, 'Request body must be a JSON object', 'validation_error');
}

function rejectInvalidQuery(): never {
  throw new ApiError(400, 'Query parameters are invalid', 'validation_error');
}

export interface DeadLetterListQuery {
  page: number;
  limit: number;
  search?: string;
}

export function validateDeadLetterParams(params: unknown): { deadLetterId: string } {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const deadLetterId = requireString(params.deadLetterId, 'deadLetterId is required');

  if (!isUuid(deadLetterId)) {
    throw new ApiError(400, 'deadLetterId must be a valid UUID', 'validation_error');
  }

  return { deadLetterId };
}

export function validateDeadLetterQuery(query: unknown): DeadLetterListQuery {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) {
    rejectInvalidQuery();
  }

  const record = query as Record<string, unknown>;
  const page = parsePositiveInteger(record.page, 1, 'page');
  const limit = parsePositiveInteger(record.limit, 10, 'limit');

  if (limit > 100) {
    throw new ApiError(400, 'limit must be 100 or less', 'validation_error');
  }

  return {
    page,
    limit,
    search: optionalString(record.search, 120, 'search must be a string up to 120 characters')
  };
}
