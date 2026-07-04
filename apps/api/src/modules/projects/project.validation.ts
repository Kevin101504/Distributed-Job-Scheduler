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

function parseNonNegativeInteger(value: unknown, fallback: number, fieldName: string): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ApiError(400, `${fieldName} must be a non-negative integer`, 'validation_error');
  }

  return parsed;
}

function rejectInvalidBody(): never {
  throw new ApiError(400, 'Request body must be a JSON object', 'validation_error');
}

function rejectInvalidQuery(): never {
  throw new ApiError(400, 'Query parameters are invalid', 'validation_error');
}

export interface CreateProjectInput {
  organizationId: string;
  name: string;
  description?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
}

export interface ProjectListQuery {
  page: number;
  limit: number;
  search?: string;
  organizationId?: string;
}

export function validateCreateProjectBody(body: unknown): CreateProjectInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  const organizationId = requireString(body.organizationId, 'organizationId is required');

  if (!isUuid(organizationId)) {
    throw new ApiError(400, 'organizationId must be a valid UUID', 'validation_error');
  }

  return {
    organizationId,
    name: requireString(body.name, 'name is required'),
    description: optionalString(body.description, 500, 'description must be a string up to 500 characters')
  };
}

export function validateUpdateProjectBody(body: unknown): UpdateProjectInput {
  if (!isBody(body)) {
    rejectInvalidBody();
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, 'name');
  const hasDescription = Object.prototype.hasOwnProperty.call(body, 'description');

  if (!hasName && !hasDescription) {
    throw new ApiError(400, 'At least one field must be provided', 'validation_error');
  }

  const result: UpdateProjectInput = {};

  if (hasName) {
    result.name = requireString(body.name, 'name is required');
  }

  if (hasDescription) {
    result.description = optionalString(body.description, 500, 'description must be a string up to 500 characters');
  }

  return result;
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

export function validateProjectQuery(query: unknown): ProjectListQuery {
  if (typeof query !== 'object' || query === null || Array.isArray(query)) {
    rejectInvalidQuery();
  }

  const record = query as Record<string, unknown>;
  const page = parsePositiveInteger(record.page, 1, 'page');
  const limit = parsePositiveInteger(record.limit, 10, 'limit');

  if (limit > 100) {
    throw new ApiError(400, 'limit must be 100 or less', 'validation_error');
  }

  const search = typeof record.search === 'string' && record.search.trim() ? record.search.trim() : undefined;
  const organizationId = typeof record.organizationId === 'string' && record.organizationId.trim() ? record.organizationId.trim() : undefined;

  if (organizationId && !isUuid(organizationId)) {
    throw new ApiError(400, 'organizationId must be a valid UUID', 'validation_error');
  }

  return {
    page,
    limit,
    search,
    organizationId
  };
}
