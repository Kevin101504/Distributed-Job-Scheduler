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

function optionalSearch(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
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

export interface CreateOrganizationInput {
  name: string;
}

export interface OrganizationListQuery {
  page: number;
  limit: number;
  search?: string;
}

export function validateCreateOrganizationBody(body: unknown): CreateOrganizationInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  return {
    name: requireString(body.name, 'name is required')
  };
}

export function validateOrganizationParams(params: unknown): { organizationId: string } {
  if (!isBody(params)) {
    rejectInvalidBody();
  }

  const organizationId = requireString(params.organizationId, 'organizationId is required');

  if (!isUuid(organizationId)) {
    throw new ApiError(400, 'organizationId must be a valid UUID', 'validation_error');
  }

  return { organizationId };
}

export function validateOrganizationQuery(query: unknown): OrganizationListQuery {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) {
    throw new ApiError(400, 'Query parameters are invalid', 'validation_error');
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
    search: optionalSearch(record.search)
  };
}
