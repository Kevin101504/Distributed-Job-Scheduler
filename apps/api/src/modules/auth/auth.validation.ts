import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';

type RequestBody = Record<string, unknown>;

function isRequestBody(value: unknown): value is RequestBody {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Email is required', 'validation_error');
  }

  const normalized = value.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new ApiError(400, 'Email format is invalid', 'validation_error');
  }

  return normalized;
}

function normalizePassword(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Password is required', 'validation_error');
  }

  const trimmed = value.trim();

  if (trimmed.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long', 'validation_error');
  }

  return trimmed;
}

function normalizeOptionalName(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new ApiError(400, 'Name must be a string', 'validation_error');
  }

  const trimmed = value.trim();

  if (trimmed.length > 100) {
    throw new ApiError(400, 'Name must be 100 characters or fewer', 'validation_error');
  }

  return trimmed.length > 0 ? trimmed : null;
}

function validateRefreshToken(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Refresh token is required', 'validation_error');
  }

  const token = value.trim();

  if (token.length < 20) {
    throw new ApiError(400, 'Refresh token is invalid', 'validation_error');
  }

  return token;
}

function rejectInvalidBody(): never {
  throw new ApiError(400, 'Request body must be a JSON object', 'validation_error');
}

function setValidatedBody(req: Request, body: Record<string, unknown>): void {
  req.body = body;
}

function handleValidation(fn: (req: Request) => void): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      fn(req);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const validateRegisterRequest = handleValidation((req) => {
  if (!isRequestBody(req.body)) {
    rejectInvalidBody();
  }

  setValidatedBody(req, {
    email: normalizeEmail(req.body.email),
    password: normalizePassword(req.body.password),
    name: normalizeOptionalName(req.body.name)
  });
});

export const validateLoginRequest = handleValidation((req) => {
  if (!isRequestBody(req.body)) {
    rejectInvalidBody();
  }

  setValidatedBody(req, {
    email: normalizeEmail(req.body.email),
    password: normalizePassword(req.body.password)
  });
});

export const validateRefreshTokenRequest = handleValidation((req) => {
  if (!isRequestBody(req.body)) {
    rejectInvalidBody();
  }

  setValidatedBody(req, {
    refreshToken: validateRefreshToken(req.body.refreshToken)
  });
});